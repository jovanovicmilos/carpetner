// Ugaoni L („Г“, kind corner-l), docs/KONSTRUKCIJA.md „Ugaoni L element“ + design/screens/UgaoniL: one carcass over the whole
// inside corner. Arm A runs along the unit's wall (`width`), arm B along the other wall of that corner (`armB`), both `depth` deep;
// one L bottom + L shelf, 2 front + 2 back rails, two HDF backs meeting in the corner, two doors joined by bi-fold hinges.
// Element coordinates (partBoxes): x along wall A from the corner, y out from wall A, z up from the carcass bottom; a unit at the
// wall's end is mirrored (x → width − x).
import type { PartBox, Spec } from './parts';
import type { Element, Mm, Point, Project, Room } from './types';
import { roomWalls } from './geometry';

export const L_ARM: Mm = 900;
export const isL = (e: Pick<Element, 'kind'>) => e.kind === 'corner-l';
export const armB = (e: Pick<Element, 'armB'>): Mm => e.armB ?? L_ARM;
/** Shortest arm worth a door: depth + 300 (design UgaoniL: under it the door would be under ~240 mm). Warning only. */
export const minArm = (depth: Mm): Mm => depth + 300;

/** Door widths per arm: the side door (170° hinges at the end of its arm) and the bi-fold one, which sits behind the side door's thickness. */
export function lDoors(e: Pick<Element, 'width' | 'armB' | 'depth' | 'sideDoor'>, gap: Mm, frontThickness: Mm): { A: Mm; B: Mm } {
  const side = e.sideDoor ?? 'A';
  const w = (arm: Mm, k: 'A' | 'B') => arm - e.depth - (k === side ? 0 : frontThickness) - gap;
  return { A: w(e.width, 'A'), B: w(armB(e), 'B') };
}

/** At the end of its wall (mirrored); same test as lCorner, without the room (front drawings have none). */
export const lAtEnd = (e: Pick<Element, 'offset'>) => e.offset > 1;

const same = (p: Point, q: Point) => Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1;

/**
 * The corner the unit stands in: at the start or end of its wall, the other wall there and arm B on it (from..to along that wall,
 * inner mm), and the angle between the walls. Null when the unit does not reach a corner with another wall.
 */
export function lCorner(room: Room, e: Pick<Element, 'wallId' | 'offset' | 'width' | 'armB'>): { at: 'start' | 'end'; wallId: string; from: Mm; to: Mm; angle: number } | null {
  const walls = roomWalls(room), w = walls.find(x => x.id === e.wallId);
  if (!w) return null;
  const at = e.offset <= 1 ? 'start' : Math.abs(e.offset + e.width - w.length) <= 1 ? 'end' : null;
  if (!at) return null;
  const q = at === 'start' ? w.a : w.b, away = (x: { a: Point; b: Point }, from: Point) => {
    const to = same(x.a, from) ? x.b : x.a, l = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    return { x: (to.x - from.x) / l, y: (to.y - from.y) / l };
  };
  const u = away(w, q);
  for (const o of walls) {
    if (o.id === w.id || o.island || !(same(o.a, q) || same(o.b, q))) continue;
    const v = away(o, q), angle = Math.round((Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))) * 1800) / Math.PI) / 10;
    if (angle > 170) continue; // straight continuation, not a corner
    const b = armB(e);
    return same(o.a, q) ? { at, wallId: o.id, from: 0, to: b, angle } : { at, wallId: o.id, from: o.length - b, to: o.length, angle };
  }
  return null;
}

/**
 * Arm B as a unit on the other wall, past arm A's depth (the stretch the other wall's units, worktop and plinth must respect):
 * same depth, legs, height and materials; null when the unit is not in a corner. It keeps the L unit's id.
 */
export function lGhost(room: Room, e: Element): Element | null {
  const c = lCorner(room, e);
  if (!c) return null;
  const { side: _s, ...rest } = e;
  return { ...rest, wallId: c.wallId, offset: c.from === 0 ? e.depth : c.from, width: armB(e) - e.depth };
}

/** The units of the project with each L unit's arm B added as its ghost (for per-wall runs: worktop, plinth, wall board, collisions). */
export const withLGhosts = (p: Project): Element[] =>
  p.elements.flatMap(e => { const g = isL(e) ? lGhost(p.room, e) : null; return g ? [e, g] : [e]; });

/** Cut-list lines of an L unit (KONSTRUKCIJA table, workshop names). `prof` shortens the doors (top profile), `backNote` = back cutout. */
export function lSpecs(p: Project, el: Element, prof: Mm, backNote?: string): Spec[] {
  const r = p.rules, t = r.carcassThickness, under = r.bottomMode === 'under';
  const A = el.width, B = armB(el), D = el.depth, H = el.height, br = r.backReduction, RAIL = 100;
  const tf = p.materials[el.materials.front]?.thickness ?? 18, side = el.sideDoor ?? 'A', doors = lDoors(el, r.frontGap, tf);
  // 'between': the L panels end at the sides' inner faces; 'under': they run under the sides (A × B) and the sides are shorter.
  const pa = under ? A : A - t, pb = under ? B : B - t;
  const lPiece = (name: string, qty: number, arm: Mm): Spec => ({ name, qty, length: pa, width: pb, kind: 'carcass', bare: true,
    lCut: { a: pa - arm, b: pb - arm }, note: `L — izrez ${pa - arm} × ${pb - arm}${arm === D ? '' : ` · krak ${arm}`}` });
  const n = el.interior?.shelves ?? el.shelves ?? 1;
  const prNote = prof ? ` · −${prof} za profil` : '';
  const door = (k: 'A' | 'B'): Spec => k === side
    ? { name: 'Krilo uz bok', qty: 1, length: H - 4 - prof, width: doors[k], kind: 'front', note: `šarke 170° · krak ${k}${prNote}` }
    : { name: 'Krilo na krilo', qty: 1, length: H - 4 - prof, width: doors[k], kind: 'front', handle: doors[k], note: `šarke krilo na krilo${prNote}` };
  return [
    { name: 'Stranica', qty: 2, length: under ? H - t : H, width: D, kind: 'carcass' },
    lPiece('Pod (L)', 1, D),
    { name: 'Vezni komad', qty: 1, length: A - t - D + RAIL, width: RAIL, kind: 'carcass', note: 'prednji, ide kroz ugao' },
    { name: 'Vezni komad', qty: 1, length: B - t - D, width: RAIL, kind: 'carcass', note: 'prednji' },
    { name: 'Vezni komad', qty: 1, length: A - t, width: RAIL, kind: 'carcass', note: 'zadnji', bare: true },
    { name: 'Vezni komad', qty: 1, length: B - t - RAIL, width: RAIL, kind: 'carcass', note: 'zadnji', bare: true },
    ...(n > 0 ? [lPiece('Fah (L)', n, D - 20)] : []),
    // shortcut: the nailed back's sizes for every back mode (groove / inset18 not worked out for the L yet).
    { name: 'Poleđina', qty: 1, length: A - br / 2, width: H - br, kind: 'back', note: backNote },
    { name: 'Poleđina', qty: 1, length: B - br / 2 - 3, width: H - br, kind: 'back', note: 'sudara se u uglu' },
    door(side), door(side === 'A' ? 'B' : 'A'),
  ];
}

/** Boards of an L unit in element coordinates, one entry per spec (same order as lSpecs; fronts empty: drawn from lFronts). */
export function lBoxes(p: Project, el: Element, specs: Spec[]): PartBox[][] {
  const t = p.rules.carcassThickness, under = p.rules.bottomMode === 'under', A = el.width, B = armB(el), D = el.depth, H = el.height;
  const mirror = lAtEnd(el), z0 = under ? t : 0;
  const m = (b: PartBox): PartBox => (mirror ? [A - b[1], A - b[0], b[2], b[3], b[4], b[5]] : b);
  const lp = (arm: Mm, z: Mm): PartBox[] => [[0, under ? A : A - t, 0, arm, z, z + t], [0, arm, arm, under ? B : B - t, z, z + t]];
  let rail = 0, back = 0;
  const n = specs.filter(s => s.name === 'Fah (L)').reduce((a, s) => a + s.qty, 0);
  return specs.map(s => {
    const bs: PartBox[] = [];
    if (s.name === 'Stranica') bs.push([A - t, A, 0, D, z0, H], [0, D, B - t, B, z0, H]);
    else if (s.name === 'Pod (L)') bs.push(...lp(D, 0));
    else if (s.name === 'Fah (L)') for (let k = 1; k <= s.qty; k++) { const z = (H * k) / (n + 1); bs.push(...lp(D - 20, z - t / 2)); }
    else if (s.name === 'Vezni komad') {
      const R = 100, top: [Mm, Mm] = [H - t, H];
      bs.push([[D - R, A - t, D - R, D, ...top], [D - R, D, D, B - t, ...top], [0, A - t, 0, R, ...top], [0, R, R, B - t, ...top]][rail++] as PartBox);
    } else if (s.name === 'Poleđina') {
      const zb = (H - s.width) / 2, z1 = zb + s.width;
      bs.push(back++ === 0 ? [0, s.length, 0, 3, zb, z1] : [0, 3, 3, 3 + s.length, zb, z1]);
    }
    return bs.map(m);
  });
}

/**
 * Both doors in element coordinates for the 3D view and drawings: `arm` A lies in the plane y = depth (x from..to), arm B in the
 * plane x = depth (y from..to); `side` = hinged to the carcass side (170°), else the bi-fold door with the handle.
 */
export function lFronts(p: Project, el: Element): { arm: 'A' | 'B'; from: Mm; to: Mm; w: Mm; h: Mm; side: boolean; name: string }[] {
  const g = p.rules.frontGap, tf = p.materials[el.materials.front]?.thickness ?? 18, s = el.sideDoor ?? 'A', w = lDoors(el, g, tf);
  const one = (k: 'A' | 'B') => {
    const end = k === 'A' ? el.width : armB(el), start = end - g / 2 - w[k];
    return { arm: k, from: start, to: end - g / 2, w: w[k], h: el.height - 4, side: k === s, name: k === s ? 'Krilo uz bok' : 'Krilo na krilo' };
  };
  return [one('A'), one('B')];
}
