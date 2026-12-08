import { roomWalls } from './geometry';
import { withLGhosts } from './cornerL';
import { PRESETS, wallUnitElevation } from './presets';
import type { ConstructionRules, EdgeSpec, Element, ExportSettings, Material, Mm, Part, Project } from './types';

/**
 * Edge band of the fronts of one decor (user 2026-12-02: fronts in more decors, each with its kant in that decor): an ABS band
 * follows the decor's code ("… siva U708" → "ABS U708") or its colour; another band type stays the project's front edge.
 */
export function frontEdgeFor(rules: Pick<ConstructionRules, 'frontEdge'>, material?: Pick<Material, 'name'>): EdgeSpec {
  if (!material || !rules.frontEdge.material.startsWith('ABS')) return rules.frontEdge;
  return { ...rules.frontEdge, material: `ABS ${decorBand(material)}` };
}
/** A board's band colour: its decor code ("Iverica 18 grafit U961" → "U961") or, without one, its colour ("MDF 19 lak mat bela" → "lak mat bela"), never another decor's. */
const decorBand = (m: Pick<Material, 'name'>) => {
  const code = m.name.split(' ').at(-1) ?? '';
  return /^[A-Z]?\d{3,4}$/.test(code) ? code : m.name.replace(/^\S+\s+\d+\s+/, '');
};
/**
 * Edge band of the carcass-thickness edges of one board (user 2026-12-03: "korpus treba da prati boju korpusa"): the band
 * follows the board's decor; the band type of the rule stays ("ABS bela" → "ABS U961", "Bela" → "U961").
 */
export function carcassEdgeFor(rules: Pick<ConstructionRules, 'carcassEdge'>, material?: Pick<Material, 'name'>): EdgeSpec {
  if (!material) return rules.carcassEdge;
  return { ...rules.carcassEdge, material: `${rules.carcassEdge.material.startsWith('ABS') ? 'ABS ' : ''}${decorBand(material)}` };
}

/**
 * Edge banding meters per band (carcass / front edge), plus rules.edgeExtra. With `materials` the front- and carcass-thickness
 * edges split per board decor (one band colour each, ordered in whole meters each); without it one line per thickness as before.
 */
export function edgeTotals(parts: Part[], rules: ConstructionRules, materials?: Record<string, Material>): { edge: EdgeSpec; meters: number; metersWithExtra: number; orderMeters: number }[] {
  const mm = new Map<string, { edge: EdgeSpec; total: number }>();
  for (const p of parts) {
    const { L1, L2, W1, W2 } = p.edges, c = rules.carcassEdge.thickness;
    // L piece: the carcass band on its two cutout edges
    for (const [t, len] of [[L1, p.length], [L2, p.length], [W1, p.width], [W2, p.width], ...(p.lCut ? [[c, p.lCut.a], [c, p.lCut.b]] : [])]) {
      if (!t) continue;
      const edge = t === rules.frontEdge.thickness ? (materials ? frontEdgeFor(rules, materials[p.materialId]) : rules.frontEdge)
        : t === rules.carcassEdge.thickness ? (materials ? carcassEdgeFor(rules, materials[p.materialId]) : rules.carcassEdge) : { material: `ABS ${t}`, thickness: t };
      const k = `${t}|${edge.material}`, cur = mm.get(k) ?? { edge, total: 0 };
      cur.total += len * p.qty; mm.set(k, cur);
    }
  }
  return [...mm.values()].map(({ edge, total }) => ({
    edge,
    meters: Math.round(total / 10) / 100,
    metersWithExtra: Math.round((total * (1 + rules.edgeExtra)) / 100) / 10,
    orderMeters: Math.ceil(Math.round(total * (1 + rules.edgeExtra)) / 1000), // whole meters to order
  }));
}

/** Sheet count estimate: ceil(m² × (1 + waste) / sheet m²). To be replaced by cut optimization. */
export function sheetEstimate(parts: Part[], materials: Record<string, Material>, rules: ConstructionRules) {
  const area = new Map<string, number>();
  for (const p of parts) area.set(p.materialId, (area.get(p.materialId) ?? 0) + p.length * p.width * p.qty);
  return [...area].map(([materialId, mm2]) => {
    const sheet = materials[materialId]?.sheet;
    const areaM2 = Math.round(mm2 / 1000) / 1000;
    const raw = sheet ? (mm2 * (1 + rules.wasteFactor)) / (sheet.l * sheet.w) : 0;
    const r = rules.sheetRounding ?? 'sheet';
    return { materialId, areaM2, sheets: r === 'm2' ? Math.round(raw * 100) / 100 : r === 'half' ? Math.ceil(raw * 2) / 2 : Math.ceil(raw) };
  });
}

const UNDER_WORKTOP = new Set(['base', 'sink', 'drawer', 'oven', 'corner-blind', 'corner-l', 'appliance-front', 'filler']);
// shortcut: fixed sink / hob cutout sizes until appliances get their own data.
const SINK = { w: 780, h: 480 }, HOB = { w: 560, h: 490 };

export type WorktopCutout =
  | { kind: 'sink' | 'hob'; centerFromLeft: Mm; centerFromFront: Mm; w: Mm; h: Mm }
  | { kind: 'sink' | 'hob'; centerFromJoint: Mm; centerFromFront: Mm; w: Mm; h: Mm };
export interface Worktop { id: string; wallId: string; length: Mm; depth: Mm; thickness: Mm; note?: string; cutouts: WorktopCutout[] }

/** Contiguous runs [start, end] of the given elements per wall, with the elements in order (an Ugaoni L's arm B counts on its wall). */
function runs(p: Project, keep: (e: Element) => boolean) {
  const all = withLGhosts(p);
  return p.room.walls.flatMap(wall => {
    const out: { wallId: string; s: Mm; e: Mm; els: Element[] }[] = [];
    for (const el of all.filter(x => x.wallId === wall.id && keep(x)).sort((x, y) => x.offset - y.offset)) {
      const last = out.at(-1);
      if (last && el.offset <= last.e) { last.e = Math.max(last.e, el.offset + el.width); last.els.push(el); }
      else out.push({ wallId: wall.id, s: el.offset, e: el.offset + el.width, els: [el] });
    }
    return out;
  });
}

/**
 * Worktops: one piece per contiguous run of base units, longest first (PDT1…). A run that stops one worktop depth short of
 * a corner whose other wall's run reaches that corner butts against it ("ugaoni spoj"); its cutouts are measured from the joint.
 * The butting piece is cut flush to the through piece's front edge (user 2026-11-24: "knap"): it starts one worktop depth from the corner.
 */
/**
 * A run may end up to this far past one worktop depth from an inside corner and still meet the other worktop there: the worktop
 * (and the wall board) closes the gap (user 2026-12-02, their L kitchen: units 640 from the corner, the panel stopped short).
 */
export const CORNER_SLACK: Mm = 200;

/** Where each worktop lies along its wall (s..e), the corner joint pulled in; same order as `worktops`. */
export function worktopSpans(p: Project, depth: Mm = 600) { return spans(p, depth).map(x => ({ wallId: x.r.wallId, s: x.s, e: x.e })); }

export function worktops(p: Project, depth: Mm = 600, thickness: Mm = 38): Worktop[] {
  return spans(p, depth).map(({ r, s, e, joint, id }) => {
    const cutouts = p.elements.filter(el => el.wallId === r.wallId && el.offset >= r.s && el.offset + el.width <= r.e && (el.kind === 'sink' || el.kind === 'oven' || el.hob))
      .map((el): WorktopCutout => {
        const c = el.offset + el.width / 2, size = el.kind === 'sink' ? SINK : HOB, kind = el.kind === 'sink' ? 'sink' : 'hob';
        return joint
          ? { kind, centerFromJoint: joint.at === 'end' ? e - c : c - s, centerFromFront: depth / 2, ...size }
          : { kind, centerFromLeft: c - r.s, centerFromFront: depth / 2, ...size };
      });
    return { id, wallId: r.wallId, length: e - s, depth, thickness, ...(joint ? { note: `ugaoni spoj sa ${joint.to}` } : {}), cutouts };
  });
}

function spans(p: Project, depth: Mm) {
  const walls = roomWalls(p.room);
  const same = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
  const all = runs(p, x => UNDER_WORKTOP.has(x.kind)).sort((x, y) => (y.e - y.s) - (x.e - x.s));
  const ids = new Map(all.map((r, i) => [r, `PDT${i + 1}`]));
  const len = (id: string) => p.room.walls.find(w => w.id === id)!.length;
  // Does run r reach the end of its wall that touches point q?
  const reaches = (r: typeof all[number], q: { x: number; y: number }) => {
    const w = walls.find(x => x.id === r.wallId)!;
    return (same(w.a, q) && r.s === 0) || (same(w.b, q) && r.e === len(r.wallId));
  };
  return all.map(r => {
    const w = walls.find(x => x.id === r.wallId)!;
    let joint: { at: 'start' | 'end'; to: string } | undefined, s = r.s, e = r.e;
    for (const [at, q, gap] of [['start', w.a, r.s], ['end', w.b, len(r.wallId) - r.e]] as const) {
      const other = gap > 0 && gap <= depth + CORNER_SLACK && all.find(o => o !== r && o.wallId !== r.wallId && reaches(o, q));
      if (other) {
        joint = { at, to: ids.get(other)! };
        if (at === 'start') s = depth; else e = len(r.wallId) - depth;
      }
    }
    return { r, s, e, joint, id: ids.get(r)! };
  });
}

/**
 * The wall board in the worktop's decor ("zidna obloga", user 2026-12-02: a board made for the wall, not the 38 mm worktop):
 * 4100 × 640, 10 mm (Kronospan; EGGER makes it 8 mm). shortcut: fixed until the workshop sets its own board.
 */
export const WALL_BOARD = { l: 4100, w: 640, thickness: 10 };

/** A piece of worktop up the wall (Project.worktopOnWall): `from`..`to` along the wall, `z0`..`z1` from the floor; ZP1… */
export interface WallPanel { id: string; wallId: string; from: Mm; to: Mm; z0: Mm; z1: Mm; length: Mm; height: Mm; thickness: Mm }

/**
 * Worktop on the wall (user 2026-12-02, "to je danas popularno"): the wall board in the worktop's decor (WALL_BOARD) on the
 * worktop's back edge, up to the wall units. Per worktop run of a chosen wall; at an inside corner it runs over the other wall's worktop to the corner
 * (less the other wall's panel when that wall has one too). Top = the wall units' bottom over that stretch, elsewhere the lowest
 * wall unit of the wall (the preset height when the wall has none); a window brings it down to the sill, a door leaves a gap.
 */
export function wallPanels(p: Project, worktopThickness: Mm = 38, depth: Mm = 600): WallPanel[] {
  const thickness = WALL_BOARD.thickness;
  const on = new Set(p.worktopOnWall ?? []);
  if (!on.size) return [];
  const walls = roomWalls(p.room), all = runs(p, x => UNDER_WORKTOP.has(x.kind));
  const same = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
  const len = (id: string) => p.room.walls.find(w => w.id === id)!.length;
  const reaches = (r: typeof all[number], q: { x: number; y: number }) => {
    const w = walls.find(x => x.id === r.wallId)!;
    return (same(w.a, q) && r.s === 0) || (same(w.b, q) && r.e === len(r.wallId));
  };
  const preset = wallUnitElevation(PRESETS[p.presetId === 'none' ? 'workshop' : p.presetId]);
  const out: WallPanel[] = [];
  for (const r of all.filter(x => on.has(x.wallId))) {
    const w = walls.find(x => x.id === r.wallId)!;
    let s = r.s, e = r.e;
    for (const [at, q, gap] of [['start', w.a, r.s], ['end', w.b, len(r.wallId) - r.e]] as const) {
      const other = gap > 0 && gap <= depth + CORNER_SLACK && all.find(o => o !== r && o.wallId !== r.wallId && reaches(o, q));
      if (other) { const cut = on.has(other.wallId) ? thickness : 0; if (at === 'start') s = cut; else e = len(r.wallId) - cut; }
    }
    const z0 = Math.max(...r.els.map(x => legsOf(p, x) + x.height)) + worktopThickness;
    const ups = withLGhosts(p).filter(x => x.wallId === r.wallId && x.kind === 'wall'); // + an L wall unit's arm B
    const base = ups.length ? Math.min(...ups.map(u => u.elevation ?? preset)) : preset;
    const ops = p.room.openings.filter(o => o.wallId === r.wallId);
    const cuts = [...new Set([s, e, ...ups.flatMap(u => [u.offset, u.offset + u.width]), ...ops.flatMap(o => [o.offset, o.offset + o.width])])]
      .filter(x => x >= s && x <= e).sort((a, b) => a - b);
    let last: WallPanel | undefined;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i], b = cuts[i + 1], m = (a + b) / 2, inside = (x: { offset: Mm; width: Mm }) => x.offset < m && m < x.offset + x.width;
      const over = ups.filter(inside), op = ops.filter(inside);
      let top = Math.min(over.length ? Math.min(...over.map(u => u.elevation ?? preset)) : base, p.room.height);
      if (op.some(o => o.kind === 'door')) top = z0;
      for (const o of op) if (o.kind === 'window') top = Math.min(top, o.sill);
      if (top - z0 < 50) { last = undefined; continue; }
      if (last && last.to === a && last.z1 === top) { last.to = b; last.length = b - last.from; continue; }
      out.push(last = { id: '', wallId: r.wallId, from: a, to: b, z0, z1: top, length: b - a, height: top - z0, thickness });
    }
  }
  out.forEach((x, i) => (x.id = `ZP${i + 1}`));
  return out;
}

/** Wall boards to buy. shortcut: by length on 4100 mm boards (pieces up to 640 high), no nesting. */
export const panelBoards = (z: WallPanel[]) => Math.ceil(z.reduce((s, x) => s + x.length, 0) / WALL_BOARD.l);

/** Plinth, wall trim, worktop connectors and silicone (docs/KONSTRUKCIJA.md counting table). */
export function accessories(p: Project, depth?: Mm, thickness?: Mm) {
  const tops = worktops(p, depth, thickness);
  return {
    plinthMeters: plinthParts(p).reduce((s, x) => s + x.length * x.qty, 0) / 1000,
    // no wall trim where the worktop goes up the wall
    wallStripMeters: tops.filter(t => !p.worktopOnWall?.includes(t.wallId)).reduce((s, t) => s + t.length, 0) / 1000,
    worktopConnectors: 3 * tops.filter(t => t.note).length,
    siliconeTubes: tops.length,
  };
}

/** Plinth front face from the carcass back (same as the 3D model: plinth sits 50 mm behind the carcass front). */
const PLINTH_SETBACK = 50;
const legsOf = (p: Project, e: Element) => e.legs ?? p.elements.find(x => x.wallId === e.wallId && x.legs)?.legs ?? 0;

/**
 * Plinth (sokla) cut from board (user 2026-11-24, docs/KONSTRUKCIJA.md "Sokla"): height = legs, material = the units' front.
 * `project.plinth` 'run' (default): one piece per run of units on legs, split into equal pieces when longer than the sheet;
 * 'unit': one piece under every unit. At an inside corner the two runs meet flush: the run that reaches deeper into the corner
 * runs through to the other plinth's back face, the other one butts against its front face.
 */
export function plinthParts(p: Project): Part[] {
  const all = runs(p, x => x.kind !== 'wall' && legsOf(p, x) > 0);
  if (!all.length) return [];
  const walls = roomWalls(p.room);
  const same = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
  const len = (id: string) => p.room.walls.find(w => w.id === id)!.length;
  const thick = (e: Element) => p.materials[e.materials.front]?.thickness ?? 18;
  // Gap between run r and corner point q, and the unit standing at that end; null when r's wall does not end at q.
  const end = (r: typeof all[number], q: { x: number; y: number }) => {
    const w = walls.find(x => x.id === r.wallId)!;
    return same(w.a, q) ? { at: 'start' as const, gap: r.s, el: r.els[0] }
      : same(w.b, q) ? { at: 'end' as const, gap: len(r.wallId) - r.e, el: r.els.reduce((a, b) => (b.offset + b.width > a.offset + a.width ? b : a)) } : null;
  };
  const out: Part[] = [];
  for (const r of all) {
    const w = walls.find(x => x.id === r.wallId)!;
    let s = r.s, e = r.e;
    for (const q of [w.a, w.b]) {
      const me = end(r, q)!;
      for (const o of all) {
        if (o.wallId === r.wallId) continue;
        const it = end(o, q);
        if (!it || me.gap > it.el.depth + 100 || it.gap > me.el.depth + 100) continue;
        const through = me.gap < it.gap || (me.gap === it.gap && all.indexOf(r) < all.indexOf(o));
        const pos = it.el.depth - PLINTH_SETBACK - (through ? thick(it.el) : 0);
        if (me.at === 'start') s = pos; else e = len(r.wallId) - pos;
      }
    }
    const piece = (from: Mm, to: Mm, el: Element, elementId: string) => {
      const height = legsOf(p, el), length = Math.round(to - from);
      out.push({ elementId, pos: `S${out.length + 1}`, name: 'Sokla', materialId: el.materials.front, qty: 1, length, width: height,
        edges: { L1: 0, L2: 0, W1: 0, W2: 0 }, cutLength: length, cutWidth: height });
    };
    if (p.plinth === 'unit') r.els.forEach((el, i) =>
      piece(i === 0 ? s : el.offset, i === r.els.length - 1 ? e : r.els[i + 1].offset, el, el.id));
    else {
      const max = p.materials[r.els[0].materials.front]?.sheet?.l ?? 2800, n = Math.ceil((e - s) / max), each = Math.floor((e - s) / n);
      for (let i = 0; i < n; i++) piece(s + i * each, i === n - 1 ? e : s + (i + 1) * each, r.els[0], `S${out.length + 1}`);
    }
  }
  return out;
}

export const EXPORT_DEFAULT: ExportSettings = { parts: true, edge: true, tops: true, hw: true, labels: false, skipBoards: [], hideCols: [] };
/** The parts that go into the saw-shop files: the boards left ticked in Podešavanje izvoza. */
export const exportParts = (parts: Part[], s: Pick<ExportSettings, 'skipBoards'>) => parts.filter(p => !s.skipBoards.includes(p.materialId));
