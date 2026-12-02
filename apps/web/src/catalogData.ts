// Katalog i cene in the browser (docs/ADMIN_KATALOG.md): the workshop's catalogue and suppliers, loaded from the server
// (apps/api/src/catalog.ts) and kept in memory only — the server is the source of truth (docs/BACKEND_MIGRATION.md).
// Sections, groups and labels follow design/src/katalog/data.js; stored values follow the API / import templates.
import { buildPriceList, catalogFromPriceList, EXAMPLE_PRICES, PRICE_ROLES, type ImportSection, type Material, type Supplier as CompareSupplier, type WorktopPrice } from 'engine';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { usePrices, workshopMaterials, type PriceSettings } from './prices';
import { PIC, type PicPath } from './catalogPic';
import { api, apiFile, ApiError, useSession } from './session';

export interface SupplierPrice { supplierId: string; code?: string; price: number; validFrom?: string }
export interface CatalogItem {
  id: string; category: string; sub?: string; code?: string; name: string; maker?: string; unit: string; price?: number;
  attrs: Record<string, string | number | boolean>; images: string[]; look?: Record<string, unknown>; supplierPrices: SupplierPrice[];
  role?: string; isDefault: boolean; archived: boolean; updatedAt: string;
}
export interface Supplier {
  id: string; name: string; pib?: string; address?: string; place?: string; contact?: string; phone?: string; email?: string;
  leadDays?: number; delivery?: number; freeFrom?: number; categories: string[]; logo?: string; archived: boolean; updatedAt: string;
}

export type SectionKey = Exclude<ImportSection, 'dobavljaci' | 'cenovnik'>;
/** [key, title, text, catalogue category] — the left menu's item sections. */
export const SECTIONS: [SectionKey, string, string, string][] = [
  ['ploce', 'Ploče', 'Iverica, MDF, lesonit, fronte i radne ploče. Slika je sken dekora — ista ide u 3D.', 'board'],
  ['kant', 'Kant', 'ABS / PVC kant po debljini i dekoru. Cena po metru.', 'edge'],
  ['okov', 'Okov', 'Šarke, vođice, nogice, ručke, mehanizmi. Podrazumevani artikal svake uloge ulazi u obračun.', 'hardware'],
  ['repro', 'Repro materijal', 'Šrafovi, tiplovi, silikon, lajsne — ono što se troši na montaži.', 'consumable'],
  ['aparati', 'Aparati', 'Ugradni aparati: mere za nišu, 3D model, cena ako je prodaješ.', 'appliance'],
  ['usluge', 'Usluge i rad', 'Sečenje, kantovanje, izrada, montaža, prevoz.', 'service'],
];
export const sectionOf = (key: string) => SECTIONS.find(s => s[0] === key);

/** Groups (chips and palette headers) per section, and which stored `sub` goes to which group. */
const GROUPS: Record<SectionKey, [string, string][]> = {
  ploce: [['iverica', 'Iverica'], ['fronta', 'Fronte'], ['radna-ploca', 'Radne ploče'], ['poledjina', 'Poleđina (Lesonit)']],
  kant: [['08', 'Kant 0,8 mm'], ['2', 'Kant 2 mm']],
  okov: [['sarka', 'Šarke'], ['vodjica', 'Vođice'], ['nogica', 'Nogice'], ['rucka', 'Ručke'], ['mehanizam', 'Mehanizmi'], ['vesaljka', 'Vešaljke i nosači']],
  repro: [['spoj', 'Spojni'], ['montaza', 'Montaža']],
  aparati: [['rerna', 'Rerne i ploče'], ['hladjenje', 'Hlađenje'], ['ostalo', 'Ostalo']],
  usluge: [['pilana', 'Pilana'], ['rad', 'Rad']],
};
const GROUP_OF: Record<string, string> = {
  radna: 'radna-ploca', hdf: 'poledjina', ledja: 'poledjina', 'nosac-police': 'vesaljka', sraf: 'spoj', spojni: 'spoj', tipl: 'spoj', konfirmat: 'spoj', silikon: 'montaza',
  lajsna: 'montaza', podloga: 'montaza', ploca: 'rerna', frizider: 'hladjenje', zamrzivac: 'hladjenje', secenje: 'pilana', kantovanje: 'pilana',
  izrada: 'rad', montaza: 'rad', prevoz: 'rad',
};
export const groupsOf = (sec: SectionKey) => GROUPS[sec];
/** The group of an item in its section; a sub the section does not list gets its own group. */
export function groupOf(sec: SectionKey, i: CatalogItem): string {
  if (sec === 'kant') { const t = Number(i.attrs.debljina_mm); return t === 0.8 ? '08' : t ? String(t).replace('.', ',') : 'ostalo'; }
  if (sec === 'usluge' && !i.sub) return i.role === 'cuttingPerM' || i.role?.startsWith('edging') ? 'pilana' : 'rad';
  const s = i.sub ?? '', g = GROUPS[sec].some(x => x[0] === s) ? s : GROUP_OF[s];
  return g && (sec !== 'repro' || g !== 'rad') ? g : s || 'ostalo';
}
export function groupTitle(sec: SectionKey, g: string) {
  return GROUPS[sec].find(x => x[0] === g)?.[1] ?? (sec === 'kant' && g !== 'ostalo' ? `Kant ${g} mm` : g === 'ostalo' ? 'Ostalo' : g[0].toUpperCase() + g.slice(1).replace(/-/g, ' '));
}

/** Units as stored (API) → as shown. */
const UNIT_T: Record<string, string> = { m2: 'm²', ploca: 'ploča', pausal: 'paušal' };
export const unitT = (u: string) => UNIT_T[u] ?? u;
export const UNITS = ['kom', 'par', 'komplet', 'm', 'm2', 'ploca', 'kg', 'kutija', 'pausal', 'element', 'dan', 'km'];

/** Role → label (design ROLES; the rest from the engine's PRICE_ROLES). */
const ROLE_T: Record<string, string> = {
  hingeSet: 'Šarka (komplet)', drawerKit: 'Klizači za fioku', leg: 'Nogica', handle: 'Ručka', liftKit: 'Mehanizam kip krila', pusher: 'Potiskivač',
  hanger: 'Vešaljka za gornji', shelfPin: 'Nosač police', plinthClip: 'Klipsa za soklu', fastenersLump: 'Spojni materijal (paušal)', wallStripPerM: 'Zidna lajsna',
  worktopFittingsLump: 'Spojnice radne ploče, silikon', sinkPad: 'Podloga za sudoperu', cuttingPerM: 'Sečenje', perElement: 'Izrada po elementu',
  installDay: 'Montaža (dan)', worktopPiece: 'Radna ploča (komad)', wallPanelPiece: 'Radna ploča (zid), komad',
};
export function roleT(role: string) {
  const m = /^(sheets|edgingPerM)\[(.+)\]$/.exec(role);
  if (m) return m[1] === 'sheets' ? `Ploča ${m[2]}` : `Kant ${m[2].replace('.', ',')}`;
  return ROLE_T[role] ?? PRICE_ROLES[role as keyof typeof PRICE_ROLES]?.name ?? role;
}
/** Scalar roles of a section's category with no priced default (the warning on top of the list). */
export function missingRoles(items: CatalogItem[], category: string) {
  return buildPriceList(items).missing.filter(r => PRICE_ROLES[r].category === category).map(roleT);
}

/** "1.450,00" */
export const rsd = (para: number) => { const [a, b] = (para / 100).toFixed(2).split('.'); return `${a.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${b}`; };
/** "1.450,00" / "1450,5" → para; NaN when not a number. */
export const toPara = (t: string) => { const n = Number(t.trim().replace(/\./g, '').replace(',', '.')); return t.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN; };

/** The supplier price in use: the cheapest one (docs/ADMIN_KATALOG.md §3.2). */
export const mainSupplier = (i: CatalogItem) => [...i.supplierPrices].sort((a, b) => a.price - b.price)[0];

/** The drawing shown when an item has no picture (catalogPic.ts kinds). */
export function drawing(i: CatalogItem, items: CatalogItem[]): PicPath[] {
  const a = i.attrs, s = i.sub ?? '', n = i.name.toLowerCase();
  const col = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);
  if (i.category === 'board') return PIC(s === 'radna-ploca' && !a.sara ? 'stone' : a.sara ? 'wood' : 'uni', col(a.boja_hex) ?? '#F5F5F1');
  if (i.category === 'edge') {
    const board = items.find(b => b.category === 'board' && a.dekor_sifra && b.attrs.dekor_sifra === a.dekor_sifra);
    return PIC(board?.attrs.sara ? 'edgeWood' : 'edge', col(board?.attrs.boja_hex) ?? '#F5F5F1');
  }
  const kind: Record<string, string> = {
    sarka: 'hinge', vodjica: /tandem|fiok|box/.test(n) ? 'drawer' : 'slide', nogica: 'leg', rucka: /dugme|knob/.test(n) ? 'knob' : 'bar',
    mehanizam: /potisk|push|tip/.test(n) ? 'push' : 'lift', vesaljka: 'hanger', 'nosac-police': 'pin', sokla: 'clip', profil: 'strip',
    sraf: 'screw', spojni: 'screw', tipl: 'dowel', konfirmat: 'screw', silikon: 'tube', lajsna: 'strip', podloga: 'pad',
    rerna: 'oven', ploca: 'hob', frizider: 'fridge', msp: 'dish', aspirator: 'hood',
  };
  if (i.category === 'service') return PIC(i.role === 'cuttingPerM' ? 'saw' : i.role === 'installDay' ? 'person' : /prevoz/.test(n) ? 'truck' : /kant|cnc|bu[sš]/.test(n) ? 'drill' : 'hammer');
  return PIC(kind[s] ?? (i.category === 'appliance' ? 'oven' : i.category === 'consumable' ? 'tube' : 'hinge'), '#E8E9EB');
}

/**
 * The workshop's boards as project materials (user 2026-12-02: 3D offers only what the workshop added from its suppliers).
 * One material per decor + thickness, so the same board from more suppliers is one choice; Poređenje lines them up by it.
 */
export const boardId = (i: CatalogItem) => /^sheets\[(.+)\]$/.exec(i.role ?? '')?.[1] ?? // an item priced by role keeps that material id (moved price list)
  `kat-${String(i.attrs.dekor_sifra || i.code || i.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Number(i.attrs.debljina_mm) || 0}`;
export const isWorktop = (i: CatalogItem) => i.sub === 'radna-ploca' || i.sub === 'radna';
const isBack = (i: CatalogItem) => ['poledjina', 'hdf', 'ledja'].includes(i.sub ?? '');
/** A board price per sheet (the engine prices boards per sheet): an m² price × the sheet's area; other units are not sheets. */
export function perSheet(i: CatalogItem, price = i.price) {
  if (price === undefined) return undefined;
  if (i.unit === 'ploca') return price;
  const l = Number(i.attrs.duzina_mm), w = Number(i.attrs.sirina_mm);
  return i.unit === 'm2' && l > 0 && w > 0 ? Math.round((price * l * w) / 1e6) : undefined;
}
/** A worktop's price per metre or piece; other units do not price a worktop. */
const worktopPrice = (i: CatalogItem, price = i.price): WorktopPrice | undefined =>
  price === undefined ? undefined : i.unit === 'm' ? { price, per: 'm' } : i.unit === 'kom' ? { price, per: 'kom' } : undefined;

export interface CatalogBoard { id: string; item: CatalogItem; items: CatalogItem[]; worktop: boolean; back: boolean; price?: number; worktopPrice?: WorktopPrice }
/** Boards and worktops of the catalogue, one per boardId: the default item, else the cheapest priced one. */
export function catalogBoards(items: CatalogItem[]): CatalogBoard[] {
  const by = new Map<string, CatalogItem[]>();
  for (const i of items) if (i.category === 'board' && !i.archived) by.set(boardId(i), [...(by.get(boardId(i)) ?? []), i]);
  return [...by].map(([id, list]) => {
    const worktop = isWorktop(list[0]), cost = (i: CatalogItem) => (worktop ? worktopPrice(i)?.price : perSheet(i));
    const priced = list.filter(i => cost(i) !== undefined).sort((a, b) => cost(a)! - cost(b)!);
    const item = priced.find(i => i.isDefault) ?? priced[0] ?? list[0];
    return { id, item, items: list, worktop, back: isBack(item), ...(worktop ? { worktopPrice: worktopPrice(item) } : { price: perSheet(item) }) };
  });
}
/** The material a catalogue board stands for (its sheet size when the item has one). */
export function boardMaterial(b: CatalogBoard): Material {
  const a = b.item.attrs, l = Number(a.duzina_mm), w = Number(a.sirina_mm);
  const kind = b.worktop ? 'worktop' : b.back ? 'hdf' : b.item.sub === 'mdf' || /\bmdf\b/i.test(b.item.name) ? 'mdf' : 'chipboard';
  return { id: b.id, name: b.item.name, thickness: Number(a.debljina_mm) || 18, kind, grain: !!a.sara, ...(l > 0 && w > 0 && { sheet: { l, w } }) };
}
/** A signed-in workshop's boards (no worktops) as materials, to pick carcass / back from; null when not a workshop (the app's own list). */
export function useCatalogMaterials(): Record<string, Material> | null {
  const items = useWorkshopCatalog(), shop = useSession(s => !!s.workshops[0]);
  return useMemo(() => (shop ? Object.fromEntries(catalogBoards(items).filter(b => !b.worktop).map(b => [b.id, boardMaterial(b)])) : null), [items, shop]);
}
/** Sheet prices of the catalogue's boards and the worktop decors' own prices, by boardId. */
function boardPrices(items: CatalogItem[]) {
  const all = catalogBoards(items);
  return {
    sheets: Object.fromEntries(all.filter(b => b.price !== undefined).map(b => [b.id, b.price!])),
    worktopDecors: Object.fromEntries(all.filter(b => b.worktopPrice).map(b => [b.id, b.worktopPrice!])),
  };
}

/** Thumbnail URLs of uploaded pictures, fetched once per file. */
const thumbs = new Map<string, Promise<string>>();
export function thumbUrl(id: string) {
  if (!thumbs.has(id)) thumbs.set(id, apiFile(`/files/${id}?thumb=1`).then(b => URL.createObjectURL(b)).catch(e => { thumbs.delete(id); throw e; }));
  return thumbs.get(id)!;
}

/** `migrated`: the workshop's old price list is in the catalogue (step 5) — from then on the catalogue alone prices quotes. */
interface CatalogState { org: string | null; items: CatalogItem[]; suppliers: Supplier[]; loaded: boolean; error: string | null; migrated: boolean }
export const useCatalog = create<CatalogState>()(() => ({ org: null, items: [], suppliers: [], loaded: false, error: null, migrated: false }));

/** Loads the signed-in workshop's catalogue (archived too: the Arhivirano filter is local) and suppliers. */
let loadingCatalog: Promise<void> | null = null;
/** Loads the catalogue; calls made while one load runs share it (the one-time moves must not run twice). */
export function loadCatalog() {
  loadingCatalog ??= doLoadCatalog().finally(() => { loadingCatalog = null; });
  return loadingCatalog;
}
async function doLoadCatalog() {
  const org = useSession.getState().workshops[0]?.id ?? null;
  if (!org) return void useCatalog.setState({ org: null, items: [], suppliers: [], loaded: true, error: null });
  try {
    const [items, suppliers] = await Promise.all([
      api<CatalogItem[]>('GET', `/organizations/${org}/catalog?archived=1`), api<Supplier[]>('GET', `/organizations/${org}/suppliers?archived=1`)]);
    const migrated = await migrateOnce(org, items);
    let fresh = migrated === 'now' ? await api<CatalogItem[]>('GET', `/organizations/${org}/catalog?archived=1`) : items;
    if (await moveLooksOnce(org, fresh)) fresh = await api<CatalogItem[]>('GET', `/organizations/${org}/catalog?archived=1`);
    useCatalog.setState({ org, items: fresh, suppliers, loaded: true, error: null, migrated: !!migrated });
  } catch (e) { useCatalog.setState({ org, loaded: true, error: e instanceof ApiError ? e.code : 'offline' }); }
}

const SECTION_OF: Record<string, ImportSection> = { board: 'ploce', edge: 'kant', hardware: 'okov', consumable: 'repro', service: 'usluge', appliance: 'aparati' };
/**
 * Step 5 of docs/ADMIN_KATALOG.md, once per workshop (flag: store key `catalogMigrated`): the old price list (the server's
 * copy of "prices", else this browser's) becomes catalogue items, one default per role that has no default yet, through the
 * import route (it matches by code / name, so a second run changes nothing). Returns 'now' when it ran, true when done before.
 * shortcut: MaterialLooks (3D textures) stay in Materijali za 3D; they move into board items' pictures later.
 */
async function migrateOnce(org: string, items: CatalogItem[]): Promise<'now' | boolean> {
  const flag = `/organizations/${org}/store/catalogMigrated`;
  const done = await api('GET', flag).then(() => true, e => !(e instanceof ApiError && e.status === 404));
  if (done) return true;
  const server = await api<{ data: PriceSettings }>('GET', `/organizations/${org}/store/prices`).then(r => r.data, () => null);
  const settings = { ...usePrices.getState(), ...server, prices: { ...EXAMPLE_PRICES, ...(server ?? usePrices.getState()).prices } };
  const mats = workshopMaterials(settings);
  const have = new Set(items.filter(i => i.isDefault && i.role && !i.archived).map(i => i.role));
  const add = catalogFromPriceList(settings.prices, Object.fromEntries(Object.entries(mats).map(([id, m]) => [id, m.name]))).filter(i => !have.has(i.role)).map(i => {
    const m = i.category === 'board' && i.code ? mats[i.code] : undefined;
    const t = /^edgingPerM\[(.+)\]$/.exec(i.role ?? '')?.[1];
    return { ...i, ...(m && { sub: m.kind === 'hdf' ? 'poledjina' : m.kind === 'worktop' ? 'radna-ploca' : m.kind === 'mdf' ? 'mdf' : 'iverica' }),
      attrs: m ? { debljina_mm: m.thickness, ...(m.sheet && { duzina_mm: m.sheet.l, sirina_mm: m.sheet.w }), sara: m.grain } : t ? { debljina_mm: Number(t) } : {} };
  });
  for (const [cat, section] of Object.entries(SECTION_OF)) {
    const rows = add.filter(i => i.category === cat).map((data, n) => ({ line: n + 2, data }));
    if (rows.length) await api('POST', `/organizations/${org}/import`, { section, rows, apply: true });
  }
  await api('PUT', flag, { data: { at: new Date().toISOString(), items: add.length } });
  return 'now';
}

const put = (i: CatalogItem) => useCatalog.setState(s => ({ items: s.items.some(x => x.id === i.id) ? s.items.map(x => (x.id === i.id ? i : x)) : [...s.items, i] }));

/** Saves fields of an item. Someone saved it since → the server's version is taken and the same fields are sent again. */
export async function saveItem(id: string, patch: Partial<CatalogItem> & { source?: 'rucno' | 'masovno' }) {
  const cur = useCatalog.getState().items.find(x => x.id === id);
  try { put(await api<CatalogItem>('PUT', `/catalog/${id}`, { ...patch, base: cur?.updatedAt })); }
  catch (e) {
    if (!(e instanceof ApiError) || e.status !== 409) throw e;
    const fresh = await api<CatalogItem>('GET', `/catalog/${id}`);
    put(await api<CatalogItem>('PUT', `/catalog/${id}`, { ...patch, base: fresh.updatedAt }));
  }
  // Another item of the same role may have lost its default on the server.
  if (patch.isDefault) await loadCatalog();
}

export async function deleteItem(id: string) {
  await api('DELETE', `/catalog/${id}`);
  useCatalog.setState(s => ({ items: s.items.filter(x => x.id !== id) }));
}

/**
 * Prices for Obračun / Poređenje / Element / Brzi start: the catalogue's role defaults over the old price list (prices.ts).
 * Before the workshop's old list is moved in (migrateOnce), a role without a priced default keeps its old price; after it the
 * catalogue alone counts and a missing role is 0 (the catalogue warns).
 */
export function withCatalog(s: PriceSettings, items: CatalogItem[], migrated = false): PriceSettings {
  const { prices: c, missing } = buildPriceList(items), kat = boardPrices(items);
  // a board's role price (sheets[<id>]) wins over its catalogue board price
  if (migrated) return { ...s, prices: { ...c, sheets: { ...kat.sheets, ...c.sheets }, worktopDecors: kat.worktopDecors } };
  const own = (Object.keys(PRICE_ROLES) as (keyof typeof PRICE_ROLES)[]).filter(r => !missing.includes(r));
  if (!own.length && !Object.keys(c.sheets).length && !Object.keys(c.edgingPerM).length && !Object.keys(kat.sheets).length && !Object.keys(kat.worktopDecors).length) return s;
  return { ...s, prices: { ...s.prices, ...Object.fromEntries(own.map(r => [r, c[r]])), sheets: { ...s.prices.sheets, ...kat.sheets, ...c.sheets }, edgingPerM: { ...s.prices.edgingPerM, ...c.edgingPerM }, worktopDecors: kat.worktopDecors } };
}

/** The price settings with the workshop's catalogue applied (loads the catalogue once when signed in to a workshop). */
/** The signed-in workshop's catalogue items, loaded once (empty when signed out / no workshop). */
export function useWorkshopCatalog(): CatalogItem[] {
  const items = useCatalog(s => s.items), cat = useCatalog(s => s.org), ws = useSession(s => s.workshops[0]?.id);
  useEffect(() => { if (ws && cat !== ws) void loadCatalog(); }, [ws, cat]);
  return ws && cat === ws ? items : NONE;
}
const NONE: CatalogItem[] = [];

export function useEffectivePrices(): PriceSettings {
  const settings = usePrices(), items = useWorkshopCatalog(), cat = useCatalog(s => s.org), migrated = useCatalog(s => s.migrated), ws = useSession(s => s.workshops[0]?.id);
  return useMemo(() => (ws && cat === ws ? withCatalog(settings, items, migrated) : settings), [settings, items, ws, cat, migrated]);
}

/**
 * Step 5b, once per workshop (flag `catalogLooksMigrated`): the old 3D looks of board materials (Materijali za 3D) move onto
 * the catalogue item of the same material — an uploaded texture becomes its picture, size / finish / licence its `look`.
 * Bundled / maker decor images stay where they are (3D still finds them by the material id). Returns true when it wrote.
 */
async function moveLooksOnce(org: string, items: CatalogItem[]): Promise<boolean> {
  const flag = `/organizations/${org}/store/catalogLooksMigrated`;
  if (await api('GET', flag).then(() => true, e => !(e instanceof ApiError && e.status === 404))) return false;
  const { useLooks, getTexture, FINISH_NAME } = await import('./materialLooks');
  const { prepare } = await import('./imagePrep');
  let wrote = false;
  for (const [key, look] of Object.entries(useLooks.getState().looks)) {
    if (key.includes(':')) continue; // worktop decors and floors are not catalogue items
    const it = items.find(i => i.category === 'board' && (i.role === `sheets[${key}]` || i.code?.toLowerCase() === key.toLowerCase()));
    if (!it || it.images.length || it.look) continue;
    const own = look.file && !look.file.startsWith('/');
    const blob = own ? await getTexture(key).catch(() => undefined) : undefined;
    const images = blob ? [(await api<{ id: string }>('POST', `/organizations/${org}/files`, await prepare(new File([blob], look.file!, { type: blob.type || 'image/jpeg' })))).id] : [];
    await api('PUT', `/catalog/${it.id}`, { ...(images.length && { images }), look: { ...(look.repeat && { repeat: look.repeat }), finish: FINISH_NAME[look.finish], license: look.license, ...(look.source && { source: look.source }) } });
    wrote = true;
  }
  await api('PUT', flag, { data: { at: new Date().toISOString() } });
  return wrote;
}

/**
 * Poređenje from the catalogue (step 5b): each supplier with the prices it has on catalogue items — boards by material id
 * (role `sheets[<id>]`, else code = id, any case), the worktop piece, cutting and edging by role; delivery from the supplier.
 * A supplier without any price there waits for an answer (prices null), like an inquiry.
 */
export function compareSuppliers(items: CatalogItem[], suppliers: Supplier[]): CompareSupplier[] {
  const live = items.filter(i => !i.archived);
  return suppliers.filter(s => !s.archived).map(s => {
    const mine = live.flatMap(i => i.supplierPrices.filter(p => p.supplierId === s.id).map(p => ({ i, p })));
    const byRole = (r: string) => mine.find(x => x.i.role === r && x.i.isDefault)?.p.price ?? mine.find(x => x.i.role === r)?.p.price;
    const sheets: Record<string, number> = {}, edgingPerM: Record<string, number> = {}, worktopDecors: Record<string, WorktopPrice> = {};
    for (const { i, p } of mine) {
      // catalogue boards by decor + thickness (the same board under another code at another supplier lines up), cheapest kept
      if (i.category === 'board') {
        const id = boardId(i), wp = isWorktop(i) ? worktopPrice(i, p.price) : undefined, ps = isWorktop(i) ? undefined : perSheet(i, p.price);
        if (wp && (worktopDecors[id]?.price ?? Infinity) > wp.price) worktopDecors[id] = wp;
        if (ps !== undefined) sheets[id] = Math.min(sheets[id] ?? Infinity, ps);
      }
      const m = /^(sheets|edgingPerM)\[(.+)\]$/.exec(i.role ?? '');
      if (m?.[1] === 'sheets') sheets[m[2]] = p.price;
      else if (m?.[1] === 'edgingPerM') edgingPerM[m[2]] = p.price;
      else if (i.category === 'board' && i.code && i.role !== 'worktopPiece' && i.role !== 'wallPanelPiece') sheets[i.code.toLowerCase()] ??= p.price;
    }
    const worktop = byRole('worktopPiece'), wallPanel = byRole('wallPanelPiece'), cutting = byRole('cuttingPerM'), dates = mine.map(x => x.p.validFrom ?? '').filter(Boolean).sort();
    return {
      id: s.id, name: s.name, leadDays: s.leadDays ?? null, ...(s.email && { email: s.email }),
      updated: dates.length ? dates[dates.length - 1].split('-').reverse().join('. ') : '—',
      prices: mine.length ? { sheets, edgingPerM, worktopDecors, ...(worktop !== undefined && { worktopPiece: worktop }), ...(wallPanel !== undefined && { wallPanelPiece: wallPanel }), ...(cutting !== undefined && { cuttingPerM: cutting }), ...(s.delivery !== undefined && { delivery: s.delivery }) } : null,
    };
  });
}
