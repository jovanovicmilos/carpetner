// Uneven walls (docs/NERAVNI_ZIDOVI.md §3): units stay square; this measures where they meet a wall that is not flat,
// a corner that is not 90°, a wall out of plumb or a floor that is not level, and suggests the fitter's fix.
// Same rules as tools/make_rooms.py `analyse`; fixtures/rooms/*.json `expected` is checked against it.
import type { Element, FitSolution, Mm, Project, Wall } from './types';
import { roomWalls } from './geometry';

export interface FitSettings {
  /** Gap limits (mm): ≤ ignore nothing; ≤ silikon; ≤ lajsna (base) / maska (wall, tall); ≤ skrojiti; above: proveri. */
  ignore: number; silikon: number; lajsna: number; skrojiti: number;
  /** Degrees: a corner closer to 90° than this is square. */
  angleTol: number;
  legAdjust: Mm; soklaScribe: Mm; scribeAllowance: Mm;
}
export const DEFAULT_FIT: FitSettings = { ignore: 2, silikon: 4, lajsna: 15, skrojiti: 40, angleTol: 0.3, legAdjust: 25, soklaScribe: 3, scribeAllowance: 20 };

export type Band = 'base' | 'wall' | 'tall';
/** Heights checked on the wall and depth used for corner gaps, per band. */
const BANDS: Record<Band, [Mm, Mm]> = { base: [100, 900], wall: [1400, 2120], tall: [0, 2100] };
const DEPTH: Record<Band, Mm> = { base: 600, wall: 350, tall: 600 };

export interface FitRun { wall: string; band: Band; from: Mm; to: Mm }
export interface FitStrip { from: Mm; to: Mm; maxGap: number; solution: FitSolution | null }
export interface FitCorner {
  between: [string, string]; angle: number; deviation: number;
  gapAtDepth?: number; depth?: Mm; kind?: 'tupi' | 'ostri';
  worktop?: { joint: 'kosi spoj'; cut: number };
  solution?: string; sideTop?: number;
}
export interface FitFloor { wall: string; band: Band; from: Mm; to: Mm; diff: number; legs: 'ok' | 'premalo'; sokla: 'skrojiti' | null }
export type FitWarning =
  | { code: 'zid-neravan'; key: string; wall: string; band: Band; from: Mm; to: Mm; maxGap: number; solution: FitSolution | null }
  | { code: 'ugao-nije-90'; key: string; between: [string, string]; angle: number; gapAtDepth: number }
  | { code: 'zid-nije-vertikalan'; key: string; between: [string, string]; top: number }
  | { code: 'pod-neravan'; key: string; wall: string; diff: number; legs: 'ok' | 'premalo' };
export interface WallFit {
  runs: (FitRun & { offset: number; maxGap: number; strips: FitStrip[] })[];
  corners: FitCorner[]; floor: FitFloor[]; warnings: FitWarning[];
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const bandOf = (e: Pick<Element, 'kind'>): Band => (e.kind === 'wall' ? 'wall' : e.kind === 'tall' ? 'tall' : 'base');

/** Runs of units per wall and band: touching units merge (a gap over 10 mm starts a new run). */
export function fitRuns(p: Project): FitRun[] {
  const out: FitRun[] = [];
  const groups = new Map<string, Element[]>();
  for (const e of p.elements) {
    const k = `${e.wallId}|${bandOf(e)}`;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  for (const [k, es] of groups) {
    const [wall, band] = k.split('|') as [string, Band];
    let cur: FitRun | null = null;
    for (const e of [...es].sort((a, b) => a.offset - b.offset)) {
      if (cur && e.offset <= cur.to + 10) cur.to = Math.max(cur.to, e.offset + e.width);
      else { if (cur) out.push(cur); cur = { wall, band, from: e.offset, to: e.offset + e.width }; }
    }
    if (cur) out.push(cur);
  }
  return out;
}

/** Deviation of the wall face at `t` along it and height `h`: profile linear between points, held past the ends; + plumb. */
function devAt(w: Wall, t: number, h: number, roomH: Mm) {
  const s = w.profile ?? [];
  let d = 0;
  if (s.length) {
    const i = s.findIndex(x => x.at >= t);
    if (i === 0) d = s[0].dev;
    else if (i < 0) d = s[s.length - 1].dev;
    else { const a = s[i - 1], b = s[i]; d = a.dev + ((b.dev - a.dev) * (t - a.at)) / (b.at - a.at); }
  }
  return d + ((w.plumb ?? 0) * h) / roomH;
}

function solution(g: number, band: Band, s: FitSettings): FitSolution | null {
  if (g <= s.ignore) return null;
  if (g <= s.silikon) return 'silikon';
  if (g <= s.lajsna) return band === 'base' ? 'lajsna' : 'maska';
  if (g <= s.skrojiti) return 'skrojiti';
  return 'proveri';
}

type Pt = { x: number; y: number };
type End = 'a' | 'b';
/** Angle at a corner between two walls, from the corner along each of them, degrees 0–180. */
function cornerAngle(c: Pt, p: Pt, q: Pt) {
  const u = Math.atan2(p.y - c.y, p.x - c.x), v = Math.atan2(q.y - c.y, q.x - c.x);
  const d = ((((v - u) * 180) / Math.PI) % 360 + 360) % 360;
  return d > 180 ? 360 - d : d;
}

/** The uneven-wall analysis of a project (pure). `runs` defaults to the project's units. */
export function wallFit(p: Project, s: FitSettings = DEFAULT_FIT, runsIn: FitRun[] = fitRuns(p)): WallFit {
  const walls = roomWalls(p.room).filter(w => !w.island);
  const byId = new Map(walls.map(w => [w.id, w]));
  const H = p.room.height;
  const runsAll = runsIn.filter(r => byId.has(r.wall));
  const samples = (r: FitRun) => {
    const w = byId.get(r.wall)!, [lo, hi] = BANDS[r.band], ts: number[] = [];
    for (let t = r.from; t <= r.to; t += 10) ts.push(t);
    if (ts[ts.length - 1] !== r.to) ts.push(r.to);
    return ts.map(t => { const a = devAt(w, t, lo, H), b = devAt(w, t, hi, H); return { t, max: Math.max(a, b), min: Math.min(a, b) }; });
  };
  // Base + tall units on one wall share one back line, wall units have their own; it stands on the most protruding point.
  const lineKey = (r: FitRun) => `${r.wall}|${r.band === 'wall' ? 'wall' : 'floor'}`;
  const line = new Map<string, number>();
  for (const r of runsAll) line.set(lineKey(r), Math.max(line.get(lineKey(r)) ?? -Infinity, ...samples(r).map(x => x.max)));

  const runs: WallFit['runs'] = [], floor: FitFloor[] = [];
  for (const r of runsAll) {
    const o = line.get(lineKey(r))!, pts = samples(r).map(x => ({ t: x.t, g: o - x.min }));
    const strips: FitStrip[] = [];
    let cur: FitStrip | null = null;
    for (const { t, g } of pts) {
      if (g > s.ignore) {
        cur ??= { from: t, to: t, maxGap: g, solution: null };
        cur.to = t; cur.maxGap = Math.max(cur.maxGap, g);
      } else if (cur) { strips.push(cur); cur = null; }
    }
    if (cur) strips.push(cur);
    for (const x of strips) { x.maxGap = r1(x.maxGap); x.solution = solution(x.maxGap, r.band, s); }
    runs.push({ ...r, offset: r1(o), maxGap: r1(Math.max(...pts.map(x => x.g))), strips });
    const f = r.band !== 'wall' && p.room.floor?.find(x => x.wallId === r.wall);
    if (f) {
      const w = byId.get(r.wall)!, z = (t: number) => f.start + ((f.end - f.start) * t) / w.length;
      const dz = Math.abs(z(r.to) - z(r.from));
      floor.push({ wall: r.wall, band: r.band, from: r.from, to: r.to, diff: r1(dz), legs: dz <= s.legAdjust ? 'ok' : 'premalo', sokla: dz > s.soklaScribe ? 'skrojiti' : null });
    }
  }

  const corners: FitCorner[] = [];
  // Corners = walls sharing an end point (drawn rooms: consecutive walls; Brzi start: B and A both start at A's start).
  const near = (p: Pt, q: Pt, tol: number) => Math.hypot(p.x - q.x, p.y - q.y) <= tol;
  const touching = (r: FitRun, wall: Wall, end: End) => r.wall === wall.id && (end === 'a' ? r.from <= 10 : r.to >= wall.length - 10);
  walls.forEach((w1, i) => walls.slice(i + 1).forEach(w2 => {
    for (const e1 of ['a', 'b'] as End[]) for (const e2 of ['a', 'b'] as End[]) {
      if (!near(w1[e1], w2[e2], Math.max(5, Math.abs(w1.thickness - w2.thickness) / 2 + 1))) continue;
      // Named the way a contour runs: the wall that ends here first; two starts / two ends keep the room's order.
      const [prev, pe, next, ne] = e1 === 'b' || e2 !== 'b' ? [w1, e1, w2, e2] : [w2, e2, w1, e1];
      const here = runsAll.filter(r => touching(r, prev, pe) || touching(r, next, ne));
      if (!here.length) continue;
      const th = cornerAngle(prev[pe], prev[pe === 'a' ? 'b' : 'a'], next[ne === 'a' ? 'b' : 'a']), dev = th - 90;
      const c: FitCorner = { between: [prev.id, next.id], angle: r1(th), deviation: r1(dev) };
      if (Math.abs(dev) >= s.angleTol) {
        const d = Math.max(...here.map(r => DEPTH[r.band])), g = d * Math.tan((Math.abs(dev) * Math.PI) / 180);
        Object.assign(c, { gapAtDepth: r1(g), depth: d, kind: dev > 0 ? 'tupi' : 'ostri' });
        if (here.some(r => touching(r, prev, pe)) && here.some(r => touching(r, next, ne))) {
          c.worktop = { joint: 'kosi spoj', cut: r1(th / 2) };
          c.solution = 'ugaoni element upija razliku; spoj radnih ploča pod uglom';
        } else c.solution = dev > 0 ? `zazor spreda: passe/stranica skrojiti po zidu (+${s.scribeAllowance} mm za skrojavanje)`
          : `spreda kraće za ${Math.round(g)} mm: odmaknuti element ili skrojiti stranicu`;
      }
      for (const r of here) {
        const side = r.wall === prev.id ? next : prev;
        if (r.band === 'tall' && side.plumb) {
          c.sideTop = r1((Math.abs(side.plumb) * BANDS.tall[1]) / H);
          c.solution = `${c.solution ? `${c.solution}; ` : ''}zid nije u vertikali: produžena stranica / passe skrojiti po visini`;
        }
      }
      corners.push(c);
    }
  }));

  const at = (id: string) => walls.findIndex(w => w.id === id);
  corners.sort((x, y) => at(x.between[1]) - at(y.between[1]) || at(x.between[0]) - at(y.between[0])); // room order, as a contour lists them
  const warnings: FitWarning[] = [];
  for (const r of runs) for (const x of r.strips)
    warnings.push({ code: 'zid-neravan', key: `zid:${r.wall}:${r.band}:${x.from}`, wall: r.wall, band: r.band, from: x.from, to: x.to, maxGap: x.maxGap, solution: x.solution });
  for (const c of corners) {
    if (c.gapAtDepth !== undefined && c.gapAtDepth > s.ignore) warnings.push({ code: 'ugao-nije-90', key: `ugao:${c.between.join('')}`, between: c.between, angle: c.angle, gapAtDepth: c.gapAtDepth });
    if ((c.sideTop ?? 0) > s.ignore) warnings.push({ code: 'zid-nije-vertikalan', key: `vert:${c.between.join('')}`, between: c.between, top: c.sideTop! });
  }
  for (const f of floor) if (f.sokla || f.legs !== 'ok') warnings.push({ code: 'pod-neravan', key: `pod:${f.wall}:${f.band}`, wall: f.wall, diff: f.diff, legs: f.legs });
  return { runs, corners, floor, warnings };
}
