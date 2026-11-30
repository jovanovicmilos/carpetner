// The client data layer (docs/BACKEND_MIGRATION.md step 2): the workshop's and the user's data on the server, the stores in
// this tab are its working copy. Price list, suppliers, templates, workshop settings, material looks, issued quotes, offer
// images, plan underlays (workshop keys, or the customer's own when there is no workshop) and preferences + drafts (always
// per user). Projects have their own sync (sync.ts), the catalogue its own collections (catalogData.ts).
// - Sign-in / app start / tab comes back: every key is loaded from the server and replaces this browser's (server wins).
// - A change is sent 1.5 s after the last one with `base` = the server version it started from; someone wrote since → 409,
//   the change is merged with theirs (engine merge3: base = the server value last seen here) and sent again.
// - Keys this browser has and the account does not: sent once (data made before signing in on this computer); another
//   account's leftovers are dropped and never sent. Keys the server deleted are removed here.
// - `useSaveState`: saving / saved / error, for the header indicator and the "leave the page?" warning.
// shortcut: the stores still keep a localStorage copy until step 3 removes their persist.
import { EXAMPLE_PRICES, merge3 } from 'engine';
import type { StoreApi, UseBoundStore } from 'zustand';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { usePlan } from './locks';
import { useLooks } from './materialLooks';
import { useOfferImage } from './offerImage';
import { usePrices, type PriceSettings } from './prices';
import { useQuotes } from './quotes';
import { api, ApiError, loadWorkshops, storeBase, useSession, type Workshop } from './session';
import { useSuppliers } from './suppliers';
import { useTemplates } from './templates';
import { useUnderlays, type Underlay } from './underlay';
import { filesOf, fromRef, toRef } from './fileRefs';
import { useWorkshop } from './workshop';

type Data = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyStore = UseBoundStore<StoreApi<any>>;
interface Binding {
  /** Key, or key prefix of a map ("quote" → "quote:<project id>"). */
  prefix: string;
  /** localStorage key the store used to persist under (before step 3): adopted once, removed after the first save. */
  legacy?: string;
  scope: 'shop' | 'me';
  read: () => Data;
  write: (key: string, v: unknown) => void;
  /** Local value nobody changed (the app's defaults): never sent as "this browser's data". */
  isDefault?: (v: unknown) => boolean;
  /** Pictures: the server keeps `file:<id>`, the store the data URL (fileRefs.ts, step 5). */
  encode?: (v: unknown, files: string) => Promise<unknown>;
  decode?: (v: unknown) => Promise<unknown>;
  /** Called with a store's set; returns the unsubscribe. */
  watch: (f: () => void) => () => void;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const plain = (s: Data) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function'));
/** A whole store as one key. */
function whole(prefix: string, store: AnyStore, fix = (v: Data) => v, legacy?: string): Binding {
  const init = plain(store.getInitialState());
  return { prefix, scope: 'shop', legacy, read: () => ({ [prefix]: plain(store.getState()) }),
    write: (_, v) => store.setState(v === undefined ? store.getInitialState() : fix(v as Data)), isDefault: v => same(v, init), watch: f => store.subscribe(f) };
}
/** A store's map field, one key per entry ("quote:<project id>"). */
function map(prefix: string, store: AnyStore, field: string, legacy?: string): Binding {
  return { prefix, scope: 'shop', legacy, watch: f => store.subscribe(f),
    read: () => Object.fromEntries(Object.entries(store.getState()[field] as Data).map(([id, v]) => [`${prefix}:${id}`, v])),
    write: (k, v) => store.setState((s: Data) => {
      const m = { ...(s[field] as Data) }, id = k.slice(prefix.length + 1);
      if (v === undefined) delete m[id]; else m[id] = v;
      return { [field]: m };
    }) };
}
/** Preferences and drafts the screens keep in localStorage (help, 3D view, panel sizes, chat dock, Pošalji drafts). */
const PREF = /^(kroj\.|kroj-posalji:|kroj-chat-dock)/;
const prefs: Binding = { prefix: 'prefs', scope: 'me',
  read: () => {
    const o: Record<string, string> = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (PREF.test(k)) o[k] = localStorage.getItem(k)!; } } catch { /* private mode */ }
    return { prefs: o };
  },
  write: (_, v) => { try { for (const [k, x] of Object.entries((v ?? {}) as Record<string, string>)) if (PREF.test(k)) localStorage.setItem(k, x); } catch { /* private mode */ } },
  // localStorage has no change event in its own tab: the 2 s check below picks preference changes up.
  watch: () => () => {} };

const BINDINGS: Binding[] = [
  whole('prices', usePrices, v => ({ ...v, prices: { ...EXAMPLE_PRICES, ...(v as unknown as PriceSettings).prices } }), 'kroj-prices'),
  whole('suppliers', useSuppliers, undefined, 'kroj-suppliers'),
  whole('templates', useTemplates, undefined, 'kroj-templates'),
  whole('workshop', useWorkshop, undefined, 'kroj-workshop'),
  whole('looks', useLooks, undefined, 'kroj-looks'),
  map('quote', useQuotes, 'byProject', 'kroj-quotes'),
  { ...map('offerImage', useOfferImage, 'byProject', 'kroj-offer-image'), encode: (v, f) => toRef(v as string, f), decode: v => fromRef(v as string) },
  { ...map('underlay', useUnderlays, 'byProject', 'kroj-underlay'),
    encode: async (v, f) => ({ ...(v as Underlay), src: await toRef((v as Underlay).src, f) }), decode: async v => ({ ...(v as Underlay), src: await fromRef((v as Underlay).src) }) },
  prefs,
];
const owns = (b: Binding, k: string) => k === b.prefix || k.startsWith(`${b.prefix}:`);
const baseOf = (b: Binding) => (b.scope === 'me' ? (useSession.getState().session ? '/me/store' : null) : storeBase());
const url = (base: string, k: string) => `${base}/${encodeURIComponent(k)}`;

/** Whose data this browser holds and which keys the account had at the last load (to tell "deleted there" from "new here"). */
const useOwner = create<{ owner: string; keys: string[] }>()(persist(() => ({ owner: '', keys: [] as string[] }), { name: 'kroj-cloud' }));

export type SaveState = 'saved' | 'saving' | 'error';
/** What the header shows (Sačuvano / Čuva se / Nije sačuvano). */
export const useSaveState = create<{ state: SaveState }>()(() => ({ state: 'saved' }));

/** Per key: the server's version and value as last seen here (the merge base). */
const server = new Map<string, { version: number; data: unknown }>();
let ready = false, busy = false, again = false, loading: Promise<void> | null = null, timer = 0;

function load() {
  loading ??= doLoad().finally(() => { loading = null; });
  return loading;
}
async function doLoad() {
  const { session } = useSession.getState(), shop = storeBase();
  if (!session || !shop) return;
  ready = false;
  const owner = `${session.user._id}|${shop}`, foreign = !!useOwner.getState().owner && useOwner.getState().owner !== owner;
  if (foreign) for (const b of BINDINGS) for (const k of Object.keys(b.read())) b.write(k, undefined); // another account's: dropped, never sent
  type Item = { key: string; version: number };
  const lists = { shop: await api<Item[]>('GET', shop), me: shop === '/me/store' ? null : await api<Item[]>('GET', '/me/store') };
  const known = new Set(foreign ? [] : useOwner.getState().keys), keys: string[] = [];
  server.clear();
  for (const b of BINDINGS) {
    const base = baseOf(b)!, items = ((b.scope === 'me' && lists.me) || lists.shop).filter(i => owns(b, i.key)), local = b.read();
    for (const it of items) {
      const { data, version } = await api<{ data: unknown; version: number }>('GET', url(base, it.key));
      server.set(it.key, { version, data });
      const shown = b.decode ? await b.decode(data) : data;
      if (!same(local[it.key], shown)) b.write(it.key, shown);
      keys.push(it.key);
    }
    for (const k of Object.keys(local)) if (!items.some(i => i.key === k) && known.has(k)) b.write(k, undefined); // deleted on the server
  }
  useOwner.setState({ owner, keys });
  ready = true;
  await push();
  if (useSaveState.getState().state === 'saved') dropLegacy(); // on the account now: the old browser copies go
}

/**
 * Data of a browser from before step 3 (docs/BACKEND_MIGRATION.md step 9): the stores' old localStorage copies are taken
 * into the stores once at start (signed out they are this tab's demo data); signed in, load() then lets the account win
 * per key and sends the rest, and the copies are removed.
 */
function adoptLegacy() {
  for (const b of BINDINGS) {
    if (!b.legacy) continue;
    let state: Data | undefined;
    try { state = JSON.parse(localStorage.getItem(b.legacy) ?? 'null')?.state; } catch { /* broken copy: ignored */ }
    if (!state) continue;
    if (state.byProject) for (const [id, v] of Object.entries(state.byProject as Data)) b.write(`${b.prefix}:${id}`, v); // map stores
    else b.write(b.prefix, { ...(b.read()[b.prefix] as Data), ...state }); // a whole store: its defaults + what was kept
  }
}
function dropLegacy() {
  try { for (const b of BINDINGS) if (b.legacy) localStorage.removeItem(b.legacy); } catch { /* private mode */ }
}

/** Sends what differs from the server's value: new keys with base 0, changed with their version; removed keys are deleted. */
async function push() {
  if (!ready) return;
  if (busy) { again = true; return; }
  busy = true;
  useSaveState.setState({ state: 'saving' });
  try {
    for (const b of BINDINGS) {
      const base = baseOf(b);
      if (!base) continue;
      const local = b.read();
      for (const [k, v] of Object.entries(local)) {
        const s = server.get(k);
        const enc = b.encode ? await b.encode(v, filesOf(base)) : v;
        if (s ? same(s.data, enc) : b.isDefault?.(v)) continue;
        await send(b, base, k, enc);
      }
      for (const k of [...server.keys()]) if (owns(b, k) && !(k in local)) {
        await api('DELETE', url(base, k));
        server.delete(k);
        useOwner.setState(o => ({ keys: o.keys.filter(x => x !== k) }));
      }
    }
    useSaveState.setState({ state: 'saved' });
  } catch { useSaveState.setState({ state: 'error' }); } // offline: tried again on the next change / check
  finally {
    busy = false;
    if (again) { again = false; void push(); }
  }
}

/** One key to the server; on 409 merged with the current value (base = what this browser last saw) and sent again. */
async function send(b: Binding, base: string, k: string, v: unknown) {
  let mine = v;
  for (let i = 0; i < 3; i++) {
    const s = server.get(k);
    try {
      const r = await api<{ version: number }>('PUT', url(base, k), { data: mine, base: s?.version ?? 0 });
      server.set(k, { version: r.version, data: mine });
      if (!useOwner.getState().keys.includes(k)) useOwner.setState(o => ({ keys: [...o.keys, k] }));
      return;
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 409) throw e;
      const cur = await api<{ data: unknown; version: number }>('GET', url(base, k));
      mine = merge3(s?.data, mine, cur.data);
      server.set(k, { version: cur.version, data: cur.data });
      const shown = b.decode ? await b.decode(mine) : mine;
      if (!same(shown, b.read()[k])) b.write(k, shown);
    }
  }
  throw new Error('conflict');
}

const soon = () => { if (!ready) return; useSaveState.setState({ state: 'saving' }); window.clearTimeout(timer); timer = window.setTimeout(() => void push(), 1500); };

/** Starts the data layer (once, from main.tsx). */
export function startRemote() {
  adoptLegacy();
  if (useSession.getState().session) void loadWorkshops().then(load).catch(() => useSaveState.setState({ state: 'error' }));
  useSession.subscribe((s, p) => {
    if (s.session?.user._id === p.session?.user._id && s.workshops[0]?.id === p.workshops[0]?.id) return;
    ready = false; server.clear();
    if (s.session) void load().catch(() => useSaveState.setState({ state: 'error' }));
  });
  for (const b of BINDINGS) b.watch(soon);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ready) void load().catch(() => {}); });
  window.setInterval(() => { if (ready && !busy) void push(); }, 2000); // preferences (no change event) and retries after an error
  // Leaving with unsent changes asks first.
  window.addEventListener('beforeunload', e => { if (useSaveState.getState().state !== 'saved') e.preventDefault(); });
  // Plan: the owner's "Aktiviraj" / add-ons go to the workshop's grants (designers keep trying it locally only).
  usePlan.subscribe((s, p) => {
    const w = useSession.getState().workshops[0];
    if (s.grants === p.grants || !w || w.role !== 'owner' || JSON.stringify(s.grants) === JSON.stringify(w.grants)) return;
    void api<Pick<Workshop, 'grants' | 'features' | 'limits'>>('PUT', `/organizations/${w.id}/grants`, { grants: s.grants })
      .then(plan => useSession.setState(st => ({ workshops: st.workshops.map(x => (x.id === w.id ? { ...x, ...plan } : x)) }))).catch(() => {});
  });
}
