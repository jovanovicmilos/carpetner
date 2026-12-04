// Katalog i cene → PriceList (docs/ADMIN_KATALOG.md §5). Every PriceList key is a role; the catalogue item marked
// "Podrazumevano" for a role gives its price. Roles: the scalar keys (`hingeSet`, `installDay`, …), `sheets[<materialId>]`
// and `edgingPerM[<thickness>]`. Pure: the web loads the workshop's catalogue and passes it in.
import type { PriceList } from './quote';

/** The fields of a catalogue item this needs (API CatalogItem). */
export interface CatalogEntry {
  category: string; name: string; unit: string; price?: number; role?: string; isDefault?: boolean; archived?: boolean;
  sub?: string; code?: string;
}

type Scalar = Exclude<keyof PriceList, 'currency' | 'sheets' | 'edgingPerM' | 'worktopDecors'>;
/** Scalar roles: name and unit as the old Cenovnik showed them, and where they live in the catalogue. */
export const PRICE_ROLES: Record<Scalar, { name: string; category: string; sub: string; unit: string }> = {
  worktopPiece: { name: 'Radna ploča (komad)', category: 'board', sub: 'radna-ploca', unit: 'kom' },
  wallPanelPiece: { name: 'Radna ploča (zid), u dekoru radne ploče (komad)', category: 'board', sub: 'radna-ploca', unit: 'kom' },
  cuttingPerM: { name: 'Sečenje', category: 'service', sub: 'secenje', unit: 'm' },
  hingeSet: { name: 'Šarka sa usporivačem + pločica', category: 'hardware', sub: 'sarka', unit: 'komplet' },
  hinge170Set: { name: 'Šarka 170° sa usporivačem + pločica', category: 'hardware', sub: 'sarka', unit: 'komplet' },
  hingeFold: { name: 'Šarka krilo na krilo', category: 'hardware', sub: 'sarka', unit: 'kom' },
  drawerKit: { name: 'Klizači za fioku', category: 'hardware', sub: 'vodjica', unit: 'par' },
  leg: { name: 'Nogica 100 mm', category: 'hardware', sub: 'nogica', unit: 'kom' },
  plinthClip: { name: 'Klipsa za soklu', category: 'hardware', sub: 'sokla', unit: 'kom' },
  handle: { name: 'Ručka 128 mm', category: 'hardware', sub: 'rucka', unit: 'kom' },
  hanger: { name: 'Vešaljka za gornji (par)', category: 'hardware', sub: 'vesaljka', unit: 'par' },
  shelfPin: { name: 'Nosač faha', category: 'hardware', sub: 'nosac-police', unit: 'kom' },
  plinthPerM: { name: 'Sokla', category: 'hardware', sub: 'sokla', unit: 'm' },
  wallStripPerM: { name: 'Zidna lajsna', category: 'consumable', sub: 'lajsna', unit: 'm' },
  fastenersLump: { name: 'Tiplovi, konfirmati, šrafovi, klamerice', category: 'consumable', sub: 'spojni', unit: 'pausal' },
  worktopFittingsLump: { name: 'Spojnice radne ploče, silikon', category: 'consumable', sub: 'spojni', unit: 'pausal' },
  sinkPad: { name: 'Aluminijumska podloga za sudoperu', category: 'consumable', sub: 'podloga', unit: 'kom' },
  profilePerM: { name: 'Alu profil na vrhu fronte', category: 'hardware', sub: 'profil', unit: 'm' },
  pusher: { name: 'Potiskivač za krilo', category: 'hardware', sub: 'mehanizam', unit: 'kom' },
  liftKit: { name: 'Mehanizam za kip krilo', category: 'hardware', sub: 'mehanizam', unit: 'komplet' },
  glassFrame: { name: 'Alu ram sa staklom', category: 'hardware', sub: 'profil', unit: 'kom' },
  perElement: { name: 'Izrada po elementu', category: 'service', sub: 'izrada', unit: 'element' },
  installDay: { name: 'Montaža kod kupca', category: 'service', sub: 'montaza', unit: 'dan' },
};

/**
 * The PriceList of a catalogue: per role the non-archived default item's price (no price = 0).
 * `missing` = scalar roles without a priced default (Obračun counts them as 0; the catalogue shows a warning row).
 * Sheets and edging without a default are simply absent: Obračun already warns per material (`unpriced`).
 */
export function buildPriceList(items: CatalogEntry[], currency = 'RSD'): { prices: PriceList; missing: Scalar[] } {
  const pick = new Map<string, number>();
  for (const i of items) if (i.role && i.isDefault && !i.archived && i.price !== undefined && !pick.has(i.role)) pick.set(i.role, i.price);
  const keyed = (prefix: string) => Object.fromEntries([...pick].filter(([r]) => r.startsWith(`${prefix}[`) && r.endsWith(']')).map(([r, p]) => [r.slice(prefix.length + 1, -1), p]));
  const roles = Object.keys(PRICE_ROLES) as Scalar[];
  const prices = { currency, sheets: keyed('sheets'), edgingPerM: keyed('edgingPerM'), ...Object.fromEntries(roles.map(r => [r, pick.get(r) ?? 0])) } as PriceList;
  return { prices, missing: roles.filter(r => !pick.has(r)) };
}

/**
 * Once, on moving to the catalogue (§5 migration): one default item per key of an old PriceList.
 * `names` = material names by id (project.materials / own materials); unknown ids keep the id as the name.
 */
export function catalogFromPriceList(p: PriceList, names: Record<string, string> = {}): (CatalogEntry & { isDefault: true })[] {
  return [
    ...Object.entries(p.sheets).map(([id, price]) => ({ category: 'board', sub: 'iverica', code: id, name: names[id] ?? id, unit: 'ploca', price, role: `sheets[${id}]`, isDefault: true as const })),
    ...Object.entries(p.edgingPerM).map(([t, price]) => ({ category: 'edge', name: `Kant ABS ${t.replace('.', ',')} mm`, unit: 'm', price, role: `edgingPerM[${t}]`, isDefault: true as const })),
    ...(Object.keys(PRICE_ROLES) as Scalar[]).map(r => ({ ...PRICE_ROLES[r], price: p[r], role: r, isDefault: true as const })),
  ];
}
