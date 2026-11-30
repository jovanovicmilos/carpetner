// Katalog i cene in the browser (docs/ADMIN_KATALOG.md): the workshop's catalogue and suppliers, loaded from the server
// (apps/api/src/catalog.ts) and kept in memory only — the server is the source of truth (docs/BACKEND_MIGRATION.md).
// Sections, groups and labels follow design/src/katalog/data.js; stored values follow the API / import templates.
import { buildPriceList, PRICE_ROLES, type ImportSection } from 'engine';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { usePrices, type PriceSettings } from './prices';
import { PIC, type PicPath } from './catalogPic';
import { api, ApiError, useSession } from './session';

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
  ['ploce', 'Ploče', 'Iverica, MDF, HDF, fronte i radne ploče. Slika je sken dekora — ista ide u 3D.', 'board'],
  ['kant', 'Kant', 'ABS / PVC kant po debljini i dekoru. Cena po metru.', 'edge'],
  ['okov', 'Okov', 'Šarke, vođice, nogice, ručke, mehanizmi. Podrazumevani artikal svake uloge ulazi u obračun.', 'hardware'],
  ['repro', 'Repro materijal', 'Šrafovi, tiplovi, silikon, lajsne — ono što se troši na montaži.', 'consumable'],
  ['aparati', 'Aparati', 'Ugradni aparati: mere za nišu, 3D model, cena ako je prodaješ.', 'appliance'],
  ['usluge', 'Usluge i rad', 'Sečenje, kantovanje, izrada, montaža, prevoz.', 'service'],
];
export const sectionOf = (key: string) => SECTIONS.find(s => s[0] === key);

/** Groups (chips and palette headers) per section, and which stored `sub` goes to which group. */
const GROUPS: Record<SectionKey, [string, string][]> = {
  ploce: [['iverica', 'Iverica'], ['fronta', 'Fronte'], ['radna-ploca', 'Radne ploče'], ['ledja', 'Leđa (HDF)']],
  kant: [['08', 'Kant 0,8 mm'], ['2', 'Kant 2 mm']],
  okov: [['sarka', 'Šarke'], ['vodjica', 'Vođice'], ['nogica', 'Nogice'], ['rucka', 'Ručke'], ['mehanizam', 'Mehanizmi'], ['vesaljka', 'Vešaljke i nosači']],
  repro: [['spoj', 'Spojni'], ['montaza', 'Montaža']],
  aparati: [['rerna', 'Rerne i ploče'], ['hladjenje', 'Hlađenje'], ['ostalo', 'Ostalo']],
  usluge: [['pilana', 'Pilana'], ['rad', 'Rad']],
};
const GROUP_OF: Record<string, string> = {
  radna: 'radna-ploca', hdf: 'ledja', 'nosac-police': 'vesaljka', sraf: 'spoj', spojni: 'spoj', tipl: 'spoj', konfirmat: 'spoj', silikon: 'montaza',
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
  installDay: 'Montaža (dan)', worktopPiece: 'Radna ploča (komad)',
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

interface CatalogState { org: string | null; items: CatalogItem[]; suppliers: Supplier[]; loaded: boolean; error: string | null }
export const useCatalog = create<CatalogState>()(() => ({ org: null, items: [], suppliers: [], loaded: false, error: null }));

/** Loads the signed-in workshop's catalogue (archived too: the Arhivirano filter is local) and suppliers. */
export async function loadCatalog() {
  const org = useSession.getState().workshops[0]?.id ?? null;
  if (!org) return void useCatalog.setState({ org: null, items: [], suppliers: [], loaded: true, error: null });
  try {
    const [items, suppliers] = await Promise.all([
      api<CatalogItem[]>('GET', `/organizations/${org}/catalog?archived=1`), api<Supplier[]>('GET', `/organizations/${org}/suppliers?archived=1`)]);
    useCatalog.setState({ org, items, suppliers, loaded: true, error: null });
  } catch (e) { useCatalog.setState({ org, loaded: true, error: e instanceof ApiError ? e.code : 'offline' }); }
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
 * A role without a priced default keeps its old price until the old list is moved into the catalogue (ADMIN_KATALOG §9 step 5);
 * then the catalogue alone counts and a missing role is 0 with the warning.
 */
export function withCatalog(s: PriceSettings, items: CatalogItem[]): PriceSettings {
  const { prices: c, missing } = buildPriceList(items);
  const own = (Object.keys(PRICE_ROLES) as (keyof typeof PRICE_ROLES)[]).filter(r => !missing.includes(r));
  if (!own.length && !Object.keys(c.sheets).length && !Object.keys(c.edgingPerM).length) return s;
  return { ...s, prices: { ...s.prices, ...Object.fromEntries(own.map(r => [r, c[r]])), sheets: { ...s.prices.sheets, ...c.sheets }, edgingPerM: { ...s.prices.edgingPerM, ...c.edgingPerM } } };
}

/** The price settings with the workshop's catalogue applied (loads the catalogue once when signed in to a workshop). */
export function useEffectivePrices(): PriceSettings {
  const settings = usePrices(), items = useCatalog(s => s.items), cat = useCatalog(s => s.org), ws = useSession(s => s.workshops[0]?.id);
  useEffect(() => { if (ws && cat !== ws) void loadCatalog(); }, [ws, cat]);
  return useMemo(() => withCatalog(settings, ws && cat === ws ? items : []), [settings, items, ws, cat]);
}
