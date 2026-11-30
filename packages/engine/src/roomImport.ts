// Room import from a DXF (CAD drawing, laser-scanner export, architect's plan) — docs/NERAVNI_ZIDOVI.md §5.
// Pure: DXF text + the user's choices in, a sketch of what would be loaded out (layers, candidate rooms, walls with their
// measured profile, openings, columns as obstacles). `importedRoom` turns it into a `Room` (wall axis points).
// Plan coordinates (mm, Y down) as parseDxf gives them. Fixtures: fixtures/rooms (tools/make_rooms.py).
import { parseDxf, type DxfEntity } from './dxfImport';
import { syncWalls } from './geometry';
import type { Mm, Obstacle, Opening, Point, Room, Wall } from './types';

export type LayerRole = 'walls' | 'openings' | 'ignore';
export interface ImportLayer { name: string; color: number; count: number; role: LayerRole }
export interface ImportWall {
  id: string; a: Point; b: Point; length: Mm; thickness: Mm;
  /** Interior angle with the previous wall, degrees. */
  angleAtStart: number;
  /** Measured face, every 100 mm (only when some point is off the straight line by more than `ignore`). */
  profile?: { at: Mm; dev: number }[];
  /** max − min deviation of the face, mm. */
  flatness: number;
}
export interface ImportOptions {
  /** Layer roles chosen by the user (else guessed from the name). */
  roles?: Record<string, LayerRole>;
  /** mm per drawing unit when the file does not say ($INSUNITS missing). */
  unitMm?: number;
  /** Check measure: the drawing is scaled by this (measured / drawn). */
  scale?: number;
  /** Which candidate room (index in `rooms`); default: one with a KUHINJA text inside, else the largest. */
  pick?: number;
  /** false = keep short jogs into the room as walls (default: they become column obstacles). */
  columns?: boolean;
  /** true = straight walls, measured profile dropped ("Ispravi zidove"). */
  straighten?: boolean;
  /** Deviation that counts (mm), default 2. */
  ignore?: number;
  /** Wall thickness when the file has no outer line (scanner), default 200. */
  thickness?: Mm;
}
export interface RoomImport {
  units: { insunits: number | null; known: boolean };
  layers: ImportLayer[];
  /** Closed room contours found on the wall layers (inner faces); `picked` is the one analysed. */
  rooms: { pts: Point[]; area: number; name?: string }[];
  picked: number;
  walls: ImportWall[];
  openings: (Omit<Opening, 'id'>)[];
  obstacles: Omit<Obstacle, 'id'>[];
  /** What the user should know (Serbian, shown in the dialog). */
  notes: string[];
}

const ROLE_RULES: [RegExp, LayerRole][] = [
  [/KOTE|DIM|TEKST|TEXT|NAMES|FURN|HATCH|NAMESTAJ|NAMEŠTAJ/i, 'ignore'],
  [/PROZOR|VRATA|OTVOR|DOOR|WIN/i, 'openings'],
  [/ZID|WALL|SCAN|MUR/i, 'walls'],
];
/** Role from the layer name (docs §5.2); layer "0" with one closed polyline = a scanner's walls. */
export function guessRole(name: string, ents: DxfEntity[]): LayerRole {
  for (const [re, role] of ROLE_RULES) if (re.test(name)) return role;
  if (name === '0' && ents.filter(e => e.layer === '0' && e.closed).length === 1) return 'walls';
  return 'ignore';
}

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const r1 = (v: number) => Math.round(v * 10) / 10;
const area = (pts: Point[]) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;
function inside(p: Point, pts: Point[]) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Closed contours on wall layers: closed polylines, chains of LINEs that close, and a dense open polyline whose ends are
 *  ≤ 1500 apart (scanner: the door is a gap; `gap` = its two ends). */
function contours(ents: DxfEntity[]) {
  const out: { pts: Point[]; gap?: [Point, Point] }[] = [];
  const toPts = (e: DxfEntity) => e.pts.map(([x, y]) => ({ x, y }));
  for (const e of ents) {
    if (e.type !== 'POLYLINE' && e.type !== 'LWPOLYLINE') continue;
    const pts = toPts(e);
    if (pts.length < 3) continue;
    const ends = dist(pts[0], pts[pts.length - 1]);
    if (ends < 1) pts.pop();
    if (e.closed || ends < 1) out.push({ pts });
    else if (pts.length >= 20 && dist(pts[0], pts[pts.length - 1]) <= 1500) out.push({ pts, gap: [pts[pts.length - 1], pts[0]] });
  }
  // LINE chains (end to end within 1 mm) that come back to their start.
  const lines = ents.filter(e => e.type === 'LINE').map(toPts), used = new Set<number>();
  lines.forEach((l, i) => {
    if (used.has(i)) return;
    const chain = [l[0], l[1]], taken = [i];
    for (let grew = true; grew;) {
      grew = false;
      lines.forEach((m, j) => {
        if (taken.includes(j) || used.has(j)) return;
        const end = chain[chain.length - 1];
        if (dist(m[0], end) < 1) { chain.push(m[1]); taken.push(j); grew = true; }
        else if (dist(m[1], end) < 1) { chain.push(m[0]); taken.push(j); grew = true; }
      });
    }
    if (chain.length > 3 && dist(chain[0], chain[chain.length - 1]) < 1) { chain.pop(); taken.forEach(t => used.add(t)); out.push({ pts: chain }); }
  });
  return out;
}

/** Corner vertices: direction change > 8° over 150 mm either side (docs §5.4), strongest first, ≥ 140 mm apart (a vertex next to a corner sees the corner through its window; a 150 niche stays). */
function corners(pts: Point[]) {
  const n = pts.length, s = [0];
  for (let i = 1; i <= n; i++) s.push(s[i - 1] + dist(pts[i - 1], pts[i % n]));
  const total = s[n];
  const at = (d: number): Point => {
    d = ((d % total) + total) % total;
    let i = 0;
    while (s[i + 1] < d) i++;
    const p = pts[i], q = pts[(i + 1) % n], k = (d - s[i]) / (s[i + 1] - s[i] || 1);
    return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
  };
  const turn = pts.map((p, i) => {
    const b = at(s[i] - 150), f = at(s[i] + 150);
    const a1 = Math.atan2(p.y - b.y, p.x - b.x), a2 = Math.atan2(f.y - p.y, f.x - p.x);
    let d = Math.abs(((a2 - a1) * 180) / Math.PI) % 360;
    if (d > 180) d = 360 - d;
    return { i, d, s: s[i] };
  });
  const picked: number[] = [];
  for (const c of [...turn].sort((x, y) => y.d - x.d)) {
    if (c.d <= 8) break;
    if (picked.every(j => { const g = Math.abs(s[j] - c.s); return Math.min(g, total - g) >= 140; })) picked.push(c.i);
  }
  return picked.sort((x, y) => x - y);
}

interface W { a: Point; b: Point; L: number; u: Point; n: Point; pts: Point[]; thickness: number }
const mkWall = (a: Point, b: Point, pts: Point[], inward: 1 | -1): W => {
  const L = dist(a, b), u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
  return { a, b, L, u, n: { x: -u.y * inward, y: u.x * inward }, pts, thickness: 0 };
};
const along = (w: W, p: Point) => ({ t: (p.x - w.a.x) * w.u.x + (p.y - w.a.y) * w.u.y, d: (p.x - w.a.x) * w.n.x + (p.y - w.a.y) * w.n.y });
const dot = (p: Point, q: Point) => p.x * q.x + p.y * q.y;

/** Face profile every 100 mm: the points' distance from the chord (into the room > 0), linear between them. */
function profileOf(w: W) {
  const td = w.pts.map(p => along(w, p)).sort((x, y) => x.t - y.t);
  const devAt = (t: number) => {
    const i = td.findIndex(x => x.t >= t);
    if (i <= 0) return i === 0 ? td[0].d : td[td.length - 1].d;
    const a = td[i - 1], b = td[i];
    return b.t === a.t ? a.d : a.d + ((b.d - a.d) * (t - a.t)) / (b.t - a.t);
  };
  const out: { at: Mm; dev: number }[] = [];
  for (let t = 0; t <= w.L; t += 100) out.push({ at: t, dev: r1(devAt(t)) + 0 });
  return out;
}

/** Interior angle between the wall ending at `p` and the one starting there. */
const angleAt = (prev: W, next: W) => {
  const c = Math.max(-1, Math.min(1, -dot(prev.u, next.u)));
  return (Math.acos(c) * 180) / Math.PI;
};

export function importRoom(text: string, o: ImportOptions = {}): RoomImport {
  const plan = parseDxf(text);
  const known = plan.insunits !== null;
  const k = (known ? 1 : o.unitMm ?? 1) * (o.scale ?? 1);
  const ents = plan.entities.map(e => ({ ...e, pts: e.pts.map(([x, y]): [number, number] => [x * k, y * k]) }));
  const ignore = o.ignore ?? 2;
  const role = (name: string) => o.roles?.[name] ?? guessRole(name, ents);
  const layers: ImportLayer[] = Object.entries(plan.layers).map(([name, color]) => ({ name, color, count: ents.filter(e => e.layer === name).length, role: role(name) }))
    .filter(l => l.count > 0);
  const notes: string[] = [];
  if (!known) notes.push('Crtež ne kaže u kojim je jedinicama — proveri mm / cm / m.');

  // Rooms = wall contours that do not contain another one (an outer face holds its inner face).
  const all = contours(ents.filter(e => role(e.layer) === 'walls'));
  const holds = (A: Point[], B: Point[]) => A !== B && Math.abs(area(A)) > Math.abs(area(B)) && B.every(p => inside(p, A));
  const cands = all.filter(c => !all.some(d => holds(c.pts, d.pts)));
  const texts = ents.filter(e => e.type === 'TEXT' || e.type === 'MTEXT');
  const rooms = cands.map(c => ({ pts: c.pts, area: Math.round(Math.abs(area(c.pts)) / 1e4) / 100,
    name: texts.find(t => inside({ x: t.pts[0][0], y: t.pts[0][1] }, c.pts))?.text }));
  const empty: RoomImport = { units: { insunits: plan.insunits, known }, layers, rooms, picked: -1, walls: [], openings: [], obstacles: [], notes };
  if (!rooms.length) { notes.push('Na slojevima zidova nema zatvorene konture prostorije. Proveri uloge slojeva.'); return empty; }
  const kitchen = rooms.findIndex(r => /KUHINJ|KITCHEN/i.test(r.name ?? ''));
  const picked = o.pick ?? (kitchen >= 0 ? kitchen : rooms.reduce((b, r, i) => (r.area > rooms[b].area ? i : b), 0));
  const room = cands[picked], pts = room.pts, inward: 1 | -1 = area(pts) > 0 ? 1 : -1;

  // Walls between corners; the first wall starts at the first corner.
  const cs = corners(pts);
  if (cs.length < 3) { notes.push('Kontura nema bar tri ugla.'); return { ...empty, picked }; }
  let ws: W[] = cs.map((c, j) => {
    const e = cs[(j + 1) % cs.length], seg: Point[] = [];
    for (let i = c; ; i = (i + 1) % pts.length) { seg.push(pts[i]); if (i === e) break; }
    return mkWall(pts[c], pts[e], seg, inward);
  });

  // Thickness: distance out to the face that holds this one (architect / CAD outer line), else the default.
  const outer = all.filter(c => holds(c.pts, pts)).sort((x, y) => Math.abs(area(x.pts)) - Math.abs(area(y.pts)))[0]?.pts;
  for (const w of ws) {
    const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 };
    let best = Infinity;
    if (outer) outer.forEach((p, i) => {
      const q = outer[(i + 1) % outer.length], dx = q.x - p.x, dy = q.y - p.y, den = -w.n.x * dy + w.n.y * dx;
      if (Math.abs(den) < 1e-9) return;
      const t = ((p.x - m.x) * dy - (p.y - m.y) * dx) / den, s = ((p.x - m.x) * -w.n.y + (p.y - m.y) * w.n.x) / den; // m − n·t = p + s·(q − p)
      if (t > 1 && s >= 0 && s <= 1) best = Math.min(best, t);
    });
    w.thickness = Number.isFinite(best) && best < 1000 ? Math.round(best) : o.thickness ?? 200;
  }

  // Columns: a short jog into the room between two walls on one line → obstacle, the two walls become one (docs §5.4).
  const cols: { host: W; offset: number; width: number; depth: number }[] = [];
  for (let again = o.columns !== false; again && ws.length >= 6;) {
    again = false;
    for (let i = 0; i < ws.length; i++) {
      const [P, X, Y, Z, E] = [0, 1, 2, 3, 4].map(d => ws[(i + d) % ws.length]);
      const ok = dot(X.u, P.n) > 0.95 && dot(Z.u, P.n) < -0.95 && dot(Y.u, P.u) > 0.95 && dot(E.u, P.u) > 0.999
        && X.L <= 600 && Z.L <= 600 && Math.abs(X.L - Z.L) <= 20 && Y.L <= 1000 && Math.abs(along(P, E.a).d) < 10;
      if (!ok) continue;
      const host = mkWall(P.a, E.b, [...P.pts, ...E.pts], inward);
      host.thickness = Math.max(P.thickness, E.thickness);
      for (const c of cols) { // an earlier column on P or E moves to the merged wall
        if (c.host === E) c.offset += Math.round(along(host, E.a).t);
        if (c.host === P || c.host === E) c.host = host;
      }
      cols.push({ host, offset: Math.round(along(host, X.a).t), width: Math.round(Y.L), depth: Math.round(X.L) });
      // Past the end of the list the merged wall becomes the first one.
      ws = i + 5 <= ws.length ? [...ws.slice(0, i), host, ...ws.slice(i + 5)] : [host, ...[...ws.slice(i), ...ws.slice(0, i)].slice(5)];
      again = true; break;
    }
  }

  const ids = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const walls: ImportWall[] = ws.map((w, j) => {
    const prof = profileOf(w), devs = prof.map(p => p.dev);
    const flat = r1(Math.max(...devs) - Math.min(...devs));
    return { id: ids[j] ?? `W${j}`, a: { x: r1(w.a.x), y: r1(w.a.y) }, b: { x: r1(w.b.x), y: r1(w.b.y) }, length: Math.round(w.L), thickness: w.thickness,
      angleAtStart: r1(angleAt(ws[(j - 1 + ws.length) % ws.length], w)), flatness: flat,
      ...(!o.straighten && devs.some(d => Math.abs(d) > ignore) && { profile: prof }) };
  });
  const idOf = (w: W) => walls[ws.indexOf(w)].id;
  const obstacles: Omit<Obstacle, 'id'>[] = cols.map(c => ({ kind: 'column', wallId: idOf(c.host), offset: c.offset, width: c.width, depth: c.depth }));
  if (cols.length) notes.push(`Ispust u prostoriju je uvezen kao stub (prepreka): ${cols.length}.`);

  // Openings: points of the opening layers inside a wall's body, paired along the wall (jambs at both ends).
  const openings: Omit<Opening, 'id'>[] = [];
  const DEF = { window: { height: 1400, sill: 900 }, door: { height: 2050, sill: 0 } };
  for (const kind of ['door', 'window'] as const) {
    const lay = ents.filter(e => role(e.layer) === 'openings' && /VRATA|DOOR/i.test(e.layer) === (kind === 'door'));
    ws.forEach(w => {
      const ts: number[] = [];
      for (const e of lay) for (const [x, y] of e.pts) { const { t, d } = along(w, { x, y }); if (t >= -1 && t <= w.L + 1 && d <= 20 && d >= -w.thickness - 20) ts.push(t); }
      const u = ts.sort((x, y) => x - y).filter((t, i, a) => i === 0 || t - a[i - 1] > 20);
      for (let i = 0; i + 1 < u.length; i += 2) openings.push({ wallId: idOf(w), kind, offset: Math.round(u[i]), width: Math.round(u[i + 1] - u[i]), ...DEF[kind] });
    });
  }
  if (room.gap) { // scanner: the contour's gap is a door
    const [g0, g1] = room.gap, w = ws.find(x => { const p = along(x, g0), q = along(x, g1); return Math.abs(p.d) < 30 && Math.abs(q.d) < 30 && p.t >= -1 && q.t <= x.L + 1; });
    if (w) { const t0 = along(w, g0).t, t1 = along(w, g1).t; openings.push({ wallId: idOf(w), kind: 'door', offset: Math.round(Math.min(t0, t1)), width: Math.round(Math.abs(t1 - t0)), ...DEF.door }); }
  }
  openings.sort((x, y) => x.wallId.localeCompare(y.wallId) || x.offset - y.offset);
  return { units: { insunits: plan.insunits, known }, layers, rooms, picked, walls, openings, obstacles, notes };
}

// shortcut: the editor measures a wall's inner length as axis − th/2 per joined end (square corners); at an off-square
// corner that differs from the real face by th/2 · cot(angle) (≈ 5 mm for 200 mm at 87°) — upgrade when the editor gets real inner corners.
/** The imported walls as a project room: wall axis points (inner face moved out by half the thickness, corners where the
 *  moved lines meet), profile / openings / obstacles kept, room height and installations from `base`. */
export function importedRoom(r: RoomImport, base: Pick<Room, 'height'> & Partial<Room>): Room {
  const n = r.walls.length;
  const line = (w: ImportWall) => {
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L };
    const sgn = area(r.walls.map(x => x.a)) > 0 ? 1 : -1, out = { x: u.y * sgn, y: -u.x * sgn }, h = w.thickness / 2;
    return { p: { x: w.a.x + out.x * h, y: w.a.y + out.y * h }, u };
  };
  const meet = (A: ReturnType<typeof line>, B: ReturnType<typeof line>): Point => {
    const den = A.u.x * B.u.y - A.u.y * B.u.x;
    if (Math.abs(den) < 1e-9) return B.p;
    const s = ((B.p.x - A.p.x) * B.u.y - (B.p.y - A.p.y) * B.u.x) / den;
    return { x: Math.round(A.p.x + A.u.x * s), y: Math.round(A.p.y + A.u.y * s) };
  };
  const ls = r.walls.map(line);
  const walls: Wall[] = r.walls.map((w, i) => ({
    id: w.id, length: w.length, thickness: w.thickness, angleToPrev: 0,
    a: meet(ls[(i - 1 + n) % n], ls[i]), b: meet(ls[i], ls[(i + 1) % n]),
    ...(w.profile && { profile: w.profile }),
  }));
  return syncWalls({ installations: [], ...base, walls,
    openings: r.openings.map((x, i) => ({ ...x, id: `O${i + 1}` })),
    obstacles: r.obstacles.map((x, i) => ({ ...x, id: `P${i + 1}` })) });
}
