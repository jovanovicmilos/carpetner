// Keeps the browser's workshop and user data on the server while signed in (user 2026-11-30: "sve treba da se prebaci na
// bazu"): price list, suppliers, templates, workshop settings, material looks, issued quotes, offer images, plan underlays
// (workshop keys, or the customer's own when there is no workshop) and preferences + drafts (always per user). Projects
// have their own sync (sync.ts); uploaded textures go through materialLooks.ts; the plan's grants are pushed below.
// The stores keep their localStorage copy as a cache; the server is the truth. Each store key is one server document.
// Pull on start / sign-in / when the tab comes back; push every 2 s what changed since the server's version (hash).
// A browser with its own data that the account does not have yet asks once: keep the account's or send this one.
// shortcut: last write wins per key (two people editing the same price list at once: the later save stays).
import type { StoreApi, UseBoundStore } from 'zustand';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { EXAMPLE_PRICES } from 'engine';
import { usePlan } from './locks';
import { useLooks } from './materialLooks';
import { useOfferImage } from './offerImage';
import { usePrices, type PriceSettings } from './prices';
import { useQuotes } from './quotes';
import { api, loadWorkshops, storeBase, useSession, type Workshop } from './session';
import { useSuppliers } from './suppliers';
import { useTemplates } from './templates';
import { useUnderlays } from './underlay';
import { useWorkshop } from './workshop';

type Data = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyStore = UseBoundStore<StoreApi<any>>;
interface Binding {
  /** Key, or key prefix of a map ("quote" → "quote:<project id>"). */
  prefix: string;
  /** Serbian name for the question ("cenovnik"). */
  name: string;
  scope: 'shop' | 'me';
  read: () => Data;
  write: (key: string, v: unknown) => void;
  /** Local value nobody changed (the app's defaults): taken over by the account's without asking. */
  isDefault?: (v: unknown) => boolean;
}

/** Short fingerprint of a value (what the server has, per key). */
export function hash(v: unknown) {
  const s = JSON.stringify(v) ?? '';
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i);
  return `${(h >>> 0).toString(36)}.${s.length}`;
}

const plain = (s: Data) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function'));
/** A whole store as one key. */
function whole(prefix: string, name: string, store: AnyStore, fix = (v: Data) => v): Binding {
  const init = hash(plain(store.getInitialState()));
  return { prefix, name, scope: 'shop', read: () => ({ [prefix]: plain(store.getState()) }),
    write: (_, v) => store.setState(v === undefined ? store.getInitialState() : fix(v as Data)), isDefault: v => hash(v) === init };
}
/** A store's map field, one key per entry ("quote:<project id>"). */
function map(prefix: string, name: string, store: AnyStore, field: string): Binding {
  return { prefix, name, scope: 'shop',
    read: () => Object.fromEntries(Object.entries(store.getState()[field] as Data).map(([id, v]) => [`${prefix}:${id}`, v])),
    write: (k, v) => store.setState((s: Data) => {
      const m = { ...(s[field] as Data) }, id = k.slice(prefix.length + 1);
      if (v === undefined) delete m[id]; else m[id] = v;
      return { [field]: m };
    }) };
}
/** Preferences and drafts the screens keep in localStorage (help, 3D view, panel sizes, chat dock, Pošalji drafts). */
const PREF = /^(kroj\.|kroj-posalji:|kroj-chat-dock)/;
const prefs: Binding = { prefix: 'prefs', name: 'podešavanja prikaza', scope: 'me',
  read: () => {
    const o: Record<string, string> = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (PREF.test(k)) o[k] = localStorage.getItem(k)!; } } catch { /* private mode */ }
    return { prefs: o };
  },
  write: (_, v) => { try { for (const [k, x] of Object.entries((v ?? {}) as Record<string, string>)) if (PREF.test(k)) localStorage.setItem(k, x); } catch { /* private mode */ } },
  isDefault: () => true }; // preferences never ask: the account's win

const BINDINGS: Binding[] = [
  whole('prices', 'cenovnik', usePrices, v => ({ ...v, prices: { ...EXAMPLE_PRICES, ...(v as unknown as PriceSettings).prices } })),
  whole('suppliers', 'dobavljači', useSuppliers),
  whole('templates', 'šabloni elemenata', useTemplates),
  whole('workshop', 'podešavanja radionice', useWorkshop),
  whole('looks', 'izgled materijala', useLooks),
  map('quote', 'izdate ponude', useQuotes, 'byProject'),
  map('offerImage', 'slike za ponudu', useOfferImage, 'byProject'),
  map('underlay', 'podloge plana', useUnderlays, 'byProject'),
  prefs,
];
const owns = (b: Binding, k: string) => k === b.prefix || k.startsWith(`${b.prefix}:`);
const baseOf = (b: Binding) => (b.scope === 'me' ? (useSession.getState().session ? '/me/store' : null) : storeBase());
const url = (base: string, k: string) => `${base}/${encodeURIComponent(k)}`;

/** What this browser knows of the server: whose data it is, and per key the server's version and its fingerprint. */
const useCloud = create<{ owner: string; at: Record<string, string>; hash: Record<string, string> }>()(persist(
  () => ({ owner: '', at: {}, hash: {} }), { name: 'kroj-cloud' }));
const seen = (k: string, at: string, h: string) => useCloud.setState(s => ({ at: { ...s.at, [k]: at }, hash: { ...s.hash, [k]: h } }));
const forget = (k: string) => useCloud.setState(s => { const { [k]: _a, ...at } = s.at, { [k]: _h, ...h } = s.hash; return { at, hash: h }; });

/** The open question (Zadrži sa naloga / Pošalji ovaj), answered in <CloudQuestion />. */
const useAsk = create<{ names: string[]; answer: ((server: boolean) => void) | null }>()(() => ({ names: [], answer: null }));

const refs = new Map<string, unknown>(); // value last matched to the server (skips hashing unchanged values)
let ready = false, busy = false, pulling: Promise<void> | null = null;

function pull() {
  pulling ??= doPull().finally(() => { pulling = null; });
  return pulling;
}
async function doPull() {
  const { session } = useSession.getState(), shop = storeBase();
  if (!session || !shop) return;
  ready = false;
  const owner = `${session.user._id}|${shop}`;
  // Another account's leftovers in this browser: the account's data replaces them, nothing of them is uploaded.
  const foreign = !!useCloud.getState().owner && useCloud.getState().owner !== owner;
  if (foreign) { useCloud.setState({ at: {}, hash: {} }); refs.clear(); }
  useCloud.setState({ owner });
  type Item = { key: string; updatedAt: string };
  const lists = { shop: await api<Item[]>('GET', shop), me: shop === '/me/store' ? null : await api<Item[]>('GET', '/me/store') };
  const asks: { b: Binding; key: string; data: unknown; at: string }[] = [];
  for (const b of BINDINGS) {
    const base = baseOf(b)!, items = ((b.scope === 'me' && lists.me) || lists.shop).filter(i => owns(b, i.key)), local = b.read();
    for (const it of items) {
      const { at, hash: known } = useCloud.getState();
      if (at[it.key] === it.updatedAt) continue;
      const { data } = await api<{ data: unknown }>('GET', url(base, it.key));
      const mine = local[it.key];
      if (!foreign && !(it.key in known) && mine !== undefined && hash(mine) !== hash(data) && !b.isDefault?.(mine)) { asks.push({ b, key: it.key, data, at: it.updatedAt }); continue; }
      b.write(it.key, data); seen(it.key, it.updatedAt, hash(data));
    }
    for (const k of Object.keys(local)) {
      if (items.some(i => i.key === k)) continue;
      if (foreign) b.write(k, undefined);                                    // the other account's: not ours
      else if (k in useCloud.getState().hash) { b.write(k, undefined); forget(k); } // deleted on the server
    }
  }
  if (asks.length) {
    const server = await new Promise<boolean>(answer => useAsk.setState({ names: [...new Set(asks.map(a => a.b.name))], answer }));
    useAsk.setState({ names: [], answer: null });
    for (const a of asks) {
      if (server) { a.b.write(a.key, a.data); seen(a.key, a.at, hash(a.data)); }
      else useCloud.setState(s => ({ at: { ...s.at, [a.key]: a.at } })); // no fingerprint → push sends this browser's
    }
  }
  ready = true;
  await push();
}

async function push() {
  if (!ready || busy) return;
  busy = true;
  try {
    for (const b of BINDINGS) {
      const base = baseOf(b);
      if (!base) continue;
      const local = b.read();
      for (const [k, v] of Object.entries(local)) {
        if (refs.get(k) === v) continue;
        const h = hash(v);
        if (h !== useCloud.getState().hash[k]) seen(k, (await api<{ updatedAt: string }>('PUT', url(base, k), { data: v })).updatedAt, h);
        refs.set(k, v);
      }
      for (const k of Object.keys(useCloud.getState().hash)) if (owns(b, k) && !(k in local)) { await api('DELETE', url(base, k)); forget(k); refs.delete(k); }
    }
  } catch { /* offline: tried again on the next round */ }
  finally { busy = false; }
}

/** Starts the store sync (once, from main.tsx). */
export function startCloud() {
  if (useSession.getState().session) void loadWorkshops().then(pull).catch(() => {});
  useSession.subscribe((s, p) => {
    if (s.session?.user._id === p.session?.user._id && s.workshops[0]?.id === p.workshops[0]?.id) return;
    ready = false; refs.clear();
    if (s.session) void pull().catch(() => {});
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ready) void pull().catch(() => {}); });
  window.setInterval(() => void push(), 2000);
  // Plan: the owner's "Aktiviraj" / add-ons go to the workshop's grants (designers keep trying it locally only).
  usePlan.subscribe((s, p) => {
    const w = useSession.getState().workshops[0];
    if (s.grants === p.grants || !w || w.role !== 'owner' || JSON.stringify(s.grants) === JSON.stringify(w.grants)) return;
    void api<Pick<Workshop, 'grants' | 'features' | 'limits'>>('PUT', `/organizations/${w.id}/grants`, { grants: s.grants })
      .then(plan => useSession.setState(st => ({ workshops: st.workshops.map(x => (x.id === w.id ? { ...x, ...plan } : x)) }))).catch(() => {});
  });
}

/** Asks once when this browser and the account both have their own data. */
export function CloudQuestion() {
  const { names, answer } = useAsk();
  if (!answer) return null;
  // Cancel's click answers first; the close that follows (also Esc) answers "keep the account's", ignored after an answer.
  return (
    <AlertDialog open onOpenChange={o => { if (!o) answer(true); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Na ovom računaru postoje drugačiji podaci</AlertDialogTitle>
          <AlertDialogDescription>
            Na ovom računaru su {names.join(', ')} drugačiji od onih na nalogu. Koje da zadržimo? Druga verzija se zamenjuje.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => answer(false)}>Pošalji ove sa računara</AlertDialogCancel>
          <AlertDialogAction onClick={() => answer(true)}>Zadrži sa naloga</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
