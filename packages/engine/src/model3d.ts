// 3D model of the project as boxes, and GLB / OBJ+MTL writers (docs/NACRTI_I_IZVOZ.md "Izvoz"): meters, Y up,
// one node per element (D1, G1…), materials by role. Pure and deterministic, like the rest of the engine.
// shortcut: boxes only (no sink bowl / hob / handles); worktops of two runs overlap in the corner.
import { frontLayout } from './fronts';
import { drawerSet, generateParts, openingOf, partBoxes } from './parts';
import { sideOf, wallGeoms, wallHeightAt, wallPoint, type WallGeom } from './geometry';
import { plinthParts, wallPanels, worktopSpans } from './totals';
import type { Element, Project } from './types';
import { armB, isL, lAtEnd, lFronts, withLGhosts } from './cornerL';

export type Mat3 = 'korpus' | 'fronta' | 'radna' | 'zid' | 'pod' | 'sokla' | 'aparat' | 'rerna' | 'rucka' | 'staklo' | 'vodilica' | 'prepreka';
/** A box: node name, material and 8 corners in plan mm (x, y, z up); corner index = along·4 + out·2 + up. */
// drawer: index (top → bottom) of the drawer this board / front / handle belongs to — the exploded view pulls drawers out
// rail: slide member 0 = outer (carcass), 1 = middle, 2 = inner (drawer) — the exploded view telescopes them
// part: cut-list position of the board (pos, e.g. D4-8) — picking a board in 3D marks its cut-list line (user 2026-11-25)
// plinth: the plinth board (not the legs) — a unit's own view hides it when the plinth is shared by the run (user 2026-11-26)
// hinge: a door front's hinge side seen from the front (L = along 0, T = top: lift-up front, B = bottom: dishwasher front opening
// top → down) — "Otvori" swings it about that edge
// swing / slide: explicit opening of an Ugaoni L door (plan mm): swing about the vertical edge at `pivot` (`free` = a point of the
// free edge, `out` = outward normal, `angle` in degrees); fold = the bi-fold door (the one with the handle): fixed to the side
// door at the bi-fold hinge edge at this plan point, it turns with it as one piece (the angle between them stays)
export interface Box3 {
  node: string; mat: Mat3; corners: [number, number, number][]; drawer?: number; rail?: 0 | 1 | 2; part?: string; hinge?: 'L' | 'R' | 'T' | 'B'; plinth?: true;
  swing?: { pivot: [number, number]; free: [number, number]; out: [number, number]; angle: number }; fold?: [number, number];
}

export const MAT_COLORS: Record<Mat3, [number, number, number]> = {
  korpus: [0.95, 0.95, 0.94], fronta: [0.75, 0.77, 0.78], radna: [0.72, 0.61, 0.46], zid: [0.93, 0.91, 0.88],
  pod: [0.85, 0.82, 0.77], sokla: [0.23, 0.22, 0.21], aparat: [0.62, 0.64, 0.66], rerna: [0.12, 0.12, 0.12], rucka: [0.12, 0.12, 0.12], staklo: [0.8, 0.88, 0.95],
  vodilica: [0.78, 0.8, 0.82], prepreka: [0.8, 0.78, 0.74],
};
const MATS = Object.keys(MAT_COLORS) as Mat3[];
const UNDER_WORKTOP = new Set<Element['kind']>(['base', 'sink', 'drawer', 'oven', 'corner-blind', 'corner-l', 'appliance-front', 'filler']);
const FRONT_T = 18, PLINTH_SETBACK = 50;

/** Box on a wall: `along` from the inner wall start, `out` from the wall axis (towards side `sd`), z from the floor; `z1` may be a function of `along` (sloped wall top). */
function onWall(node: string, mat: Mat3, g: WallGeom, sd: 1 | -1, a0: number, a1: number, o0: number, o1: number, z0: number, z1: number | ((a: number) => number)): Box3 {
  const corners: Box3['corners'] = [];
  for (const a of [a0, a1]) for (const o of [o0, o1]) for (const z of [z0, typeof z1 === 'number' ? z1 : z1(a)]) { const p = wallPoint(g, a, o, sd); corners.push([p.x, p.y, z]); }
  return { node, mat, corners };
}

/**
 * `detail`: the realistic 3D view — carcass as real boards (sides, bottom, rails / top, dividers, shelves, back), fronts of the
 * front material's thickness, 3D handles per opening, sink / hob / tap on the worktop. Without it: one box per carcass (exports).
 */
export function sceneBoxes(p: Project, worktopThickness = 38, worktopDepth = 600, detail = false, legs = detail): Box3[] {
  const geoms = wallGeoms(p.room), out: Box3[] = [];
  const legsOf = (e: Element) => e.legs ?? p.elements.find(x => x.wallId === e.wallId && x.legs)?.legs ?? 0;
  const bottom = (e: Element) => (e.kind === 'wall' ? e.elevation ?? 0 : legsOf(e));

  // Walls, split around openings (below the sill and above the opening).
  for (const g of Object.values(geoms)) {
    if (g.wall.island) continue;
    const node = `Zid_${g.wall.id}`, t = g.th / 2, start = -g.offA, end = g.L - g.offA, H = (a: number) => wallHeightAt(p.room, g, a);
    const ops = p.room.openings.filter(o => o.wallId === g.wall.id).sort((a, b) => a.offset - b.offset);
    let from = start;
    for (const o of ops) {
      if (o.offset > from) out.push(onWall(node, 'zid', g, 1, from, o.offset, -t, t, 0, H));
      if (o.sill > 0) out.push(onWall(node, 'zid', g, 1, o.offset, o.offset + o.width, -t, t, 0, o.sill));
      if (o.sill + o.height < Math.min(H(o.offset), H(o.offset + o.width))) out.push(onWall(node, 'zid', g, 1, o.offset, o.offset + o.width, -t, t, o.sill + o.height, H));
      if (detail && o.kind === 'window') out.push(onWall(node, 'staklo', g, 1, o.offset, o.offset + o.width, -4, 4, o.sill, o.sill + o.height));
      from = Math.max(from, o.offset + o.width);
    }
    if (end > from) out.push(onWall(node, 'zid', g, 1, from, end, -t, t, 0, H));
  }

  // Floor under the wall axes.
  const xs = Object.values(geoms).flatMap(g => [g.ax, g.ax + g.ux * g.L]), ys = Object.values(geoms).flatMap(g => [g.ay, g.ay + g.uy * g.L]);
  if (xs.length) {
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const corners: Box3['corners'] = [];
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [-20, 0]) corners.push([x, y, z]);
    out.push({ node: 'Pod', mat: 'pod', corners });
  }

  // Obstacles (user 2026-11-26: "stub se ne vidi u 3D"): chimney, column, duct, radiator, other — a box of their plan size, from
  // their elevation up to their height (default: the ceiling). A free-standing fridge ("Frižider…") is drawn as an appliance instead.
  for (const o of p.room.obstacles ?? []) {
    if (o.kind === 'other' && o.label?.startsWith('Frižider')) continue;
    const node = `Prepreka_${o.id}`, z0 = o.elevation ?? 0;
    if (o.x !== undefined && o.y !== undefined) {
      const corners: Box3['corners'] = [];
      for (const x of [o.x, o.x + o.width]) for (const y of [o.y, o.y + o.depth]) for (const z of [z0, z0 + (o.height ?? p.room.height - z0)]) corners.push([x, y, z]);
      out.push({ node, mat: 'prepreka', corners });
      continue;
    }
    const g = o.wallId ? geoms[o.wallId] : undefined;
    if (!g) continue;
    const a0 = o.offset ?? 0, top = o.height !== undefined ? z0 + o.height : Math.min(wallHeightAt(p.room, g, a0), wallHeightAt(p.room, g, a0 + o.width));
    // on a wall: part of that wall's node, so the 3D view hides it with the wall (doll house)
    out.push(onWall(`Zid_${g.wall.id}`, 'prepreka', g, sideOf(geoms, o), a0, a0 + o.width, g.th / 2, g.th / 2 + o.depth, z0, top));
  }

  const allParts = detail ? generateParts(p, false, true) : []; // with deleted lines: their boards are still drawn // once, for the front → cut-list line match
  const plinth = detail ? plinthParts(p) : [];
  for (const e of p.elements) {
    const g = geoms[e.wallId];
    if (!g) continue;
    const sd = sideOf(geoms, e), face = g.th / 2, z0 = bottom(e), z1 = z0 + e.height;
    const box = (mat: Mat3, a0: number, a1: number, o0: number, o1: number, b0: number, b1: number) =>
      out.push(onWall(e.label, mat, g, sd, e.offset + a0, e.offset + a1, face + o0, face + o1, b0, b1));
    // Drawer z ranges (from their boxes), to tag the drawer's front and handle with the same index.
    const dz: [number, number][] = [];
    const tag = (k: number | undefined, b0?: number, b1?: number) => {
      if (k === undefined) return;
      out[out.length - 1].drawer = k;
      if (b0 !== undefined && b1 !== undefined) dz[k] = [Math.min(b0, dz[k]?.[0] ?? b0), Math.max(b1, dz[k]?.[1] ?? b1)];
    };
    const inDrawer = (b0: number, b1: number) => { const m = (b0 + b1) / 2; const k = dz.findIndex(r => r && m >= r[0] - 60 && m <= r[1] + 60); return k < 0 ? undefined : k; };
    if (detail) carcassBoards(p, e, (mat, a0, a1, o0, o1, b0, b1, k, r, pos) => { box(mat, a0, a1, o0, o1, b0, b1); tag(k, b0, b1); if (r !== undefined) out[out.length - 1].rail = r; if (pos) out[out.length - 1].part = pos; }, z0);
    else if (e.kind !== 'filler') box(e.kind === 'appliance-front' ? 'aparat' : 'korpus', 0, e.width, 0, e.depth, z0, z1);
    const L = isL(e), mirror = L && lAtEnd(e), mx = (a: number) => (mirror ? e.width - a : a);
    // Ugaoni L, element coordinates (cornerL.ts): arm B is x 0..D, y D..armB from the corner (mirrored at the wall's end)
    const lbox = (mat: Mat3, a0: number, a1: number, o0: number, o1: number, b0: number, b1: number) => box(mat, Math.min(mx(a0), mx(a1)), Math.max(mx(a0), mx(a1)), o0, o1, b0, b1);
    if (L && !detail) lbox('korpus', 0, e.depth, e.depth, armB(e), z0, z1);
    const { fronts, ovenTop } = frontLayout(e, p.rules);
    // Front rect → its cut-list line by size (a front with a top profile is shorter by the profile); each piece used once.
    const frontParts = detail ? allParts.filter(x => x.elementId === e.id && x.materialId === e.materials.front).map(x => ({ ...x, left: x.qty })) : [];
    const frontPart = (w: number, h: number) => {
      const m = frontParts.find(x => x.left > 0 && Math.abs(x.width - w) <= 1 && h - x.length >= -1 && h - x.length <= 41) ?? frontParts.find(x => x.left > 0 && Math.abs(x.length - w) <= 1 && Math.abs(x.width - h) <= 41);
      if (m) m.left--;
      return m?.pos;
    };
    const ft = detail ? p.materials[e.materials.front]?.thickness ?? FRONT_T : FRONT_T;
    for (const f of fronts) {
      const niche = f.label === 'rerna' || f.label === 'MT' || f.label === 'aspirator';
      if (detail && (f.label === 'otvoreno' || niche)) continue; // detail: niches get an appliance model (applianceSpots)
      if (f.label === 'staklo') { // vitrina: aluminium frame (hardware "Alu ram sa staklom") around a glass pane
        const fw = Math.min(20, f.w / 4, f.h / 4), xa = f.x, xb = f.x + f.w, za = z1 - f.y - f.h, zb = z1 - f.y, o = e.depth;
        box('aparat', xa, xb, o, o + ft, zb - fw, zb); box('aparat', xa, xb, o, o + ft, za, za + fw);
        box('aparat', xa, xa + fw, o, o + ft, za + fw, zb - fw); box('aparat', xb - fw, xb, o, o + ft, za + fw, zb - fw);
        box('staklo', xa + fw, xb - fw, o + ft / 2 - 2, o + ft / 2 + 2, za + fw, zb - fw);
        continue;
      }
      box(niche ? 'rerna' : 'fronta', f.x, f.x + f.w, e.depth, e.depth + ft, z1 - f.y - f.h, z1 - f.y);
      if (f.hinge && !niche) out[out.length - 1].hinge = f.hinge;
      else if (f.label === 'MSP') out[out.length - 1].hinge = 'B'; // dishwasher front: like a kip, but top → down (user 2026-11-26)
      if (detail && !niche) { const pos = frontPart(f.w, f.h); if (pos) out[out.length - 1].part = pos; }
      if (detail && !f.hinge && !f.label) tag(inDrawer(z1 - f.y - f.h, z1 - f.y)); // a drawer front (doors have a hinge, others a label)
    }
    if (L) {
      // Both doors (lFronts): the side door swings 90° about its hinges at the end of its arm, the bi-fold door (handle) stays fixed
      // to it at the bi-fold hinges and turns with it (user 2026-12-04) (design UgaoniL „Otvori fronte“). Door A is the frontLayout box above.
      const doors = lFronts(p, e), D = e.depth, sd = sideOf(geoms, e);
      /** element (along, out) → plan point */
      const w = (a: number, o: number): [number, number] => { const q = wallPoint(g, e.offset + mx(a), g.th / 2 + o, sd); return [q.x, q.y]; };
      const s = doors.find(d => d.side)!, f = doors.find(d => !d.side)!, dB = doors.find(d => d.arm === 'B')!;
      const zb = z1 - 2 - dB.h, zt = z1 - 2;
      lbox('fronta', D, D + ft, dB.from, dB.to, zb, zt);
      const bBox = out[out.length - 1];
      if (detail) { const pos = frontPart(dB.w, dB.h); if (pos) bBox.part = pos; }
      const aBox = out.slice(0, -1).reverse().find(b => b.node === e.label && b.mat === 'fronta')!;
      delete aBox.hinge;
      const sBox = s.arm === 'A' ? aBox : bBox, fBox = s.arm === 'A' ? bBox : aBox;
      // local (along, out) points of the side door's hinge edge and free edge, and its outward normal
      const [pv, fr, nrm]: [[number, number], [number, number], [number, number]] = s.arm === 'A'
        ? [[s.to, D + ft], [s.from, D + ft], [0, 1]] : [[D + ft, s.to], [D + ft, s.from], [1, 0]];
      const pw = w(...pv), o0 = w(0, 0), on = w(nrm[0], nrm[1]);
      sBox.swing = { pivot: pw, free: w(...fr), out: [on[0] - o0[0], on[1] - o0[1]], angle: 90 };
      fBox.fold = w(D + ft, D + ft);
      // handle on the bi-fold door by the project's opening (user 2026-12-11: was a bar at the top, also on a wall L and with push);
      // door A's comes from handles() below, arm B's the same way: along = plan y, hinge 'L' = handle by its free edge (the arm's end)
      if (detail && f.arm === 'B') handles(p, e, [{ x: f.from, y: 2, w: f.w, h: f.h, hinge: 'L' }], (a0, a1, o0, o1, b0, b1) => lbox('rucka', D + ft + o0, D + ft + o1, a0, a1, z1 - b1, z1 - b0));
    }
    if (detail) handles(p, e, fronts, (a0, a1, o0, o1, b0, b1) => {
      box('rucka', a0, a1, e.depth + ft + o0, e.depth + ft + o1, z1 - b1, z1 - b0);
      const f = fronts.find(f => !f.hinge && !f.label && z1 - b1 >= z1 - f.y - f.h - 1 && z1 - b0 <= z1 - f.y + 1);
      if (f) tag(inDrawer(z1 - f.y - f.h, z1 - f.y));
    });
    if (ovenTop !== null && !detail) box('rerna', 2, e.width - 2, e.depth, e.depth + FRONT_T, z1 - ovenTop, z1 - 2);
    if (L && e.kind === 'corner-l' && z0 > 0) {
      // Ugaoni L plinth along the inner L (as plinthParts): arm A runs through to arm B's plinth back face; 6 legs (hardware)
      const D = e.depth, back = D - PLINTH_SETBACK, B = armB(e);
      lbox('sokla', back - FRONT_T, e.width, back - FRONT_T, back, 0, z0); out[out.length - 1].plinth = true;
      lbox('sokla', back - FRONT_T, back, back, B, 0, z0); out[out.length - 1].plinth = true;
      if (legs) for (const [x, y] of [[e.width - 90, 50], [e.width - 90, back - FRONT_T - 60], [50, B - 90], [back - FRONT_T - 60, B - 90], [back - FRONT_T - 60, back - FRONT_T - 60], [50, 50]]) lbox('sokla', x, x + 40, y, y + 40, 0, z0);
    } else if (e.kind !== 'wall' && z0 > 0) {
      const back = e.depth - PLINTH_SETBACK;
      box('sokla', 0, e.width, back - FRONT_T, back, 0, z0);
      out[out.length - 1].plinth = true;
      // cut-list line only in 'unit' mode: a run-length plinth (user 2026-11-25) belongs to no single unit
      const sp = plinth.find(x => x.elementId === e.id);
      if (sp) out[out.length - 1].part = sp.pos;
      // Legs (user 2026-11-22): 4 per unit, 40 × 40, 50 mm in from the sides; the front pair stands behind the plinth.
      if (legs) for (const x of [50, e.width - 90]) for (const o of [50, back - FRONT_T - 60]) box('sokla', x, x + 40, o, o + 40, 0, z0);
    }
  }

  // Worktops: one slab per contiguous run of base units on a wall.
  for (const g of Object.values(geoms)) {
    const run = withLGhosts(p).filter(e => e.wallId === g.wall.id && UNDER_WORKTOP.has(e.kind)).sort((a, b) => a.offset - b.offset); // + an Ugaoni L's arm B
    const slabs: { s: number; e: number; z: number; sd: 1 | -1 }[] = [];
    for (const e of run) {
      const last = slabs.at(-1), z = bottom(e) + e.height;
      if (last && e.offset <= last.e) { last.e = Math.max(last.e, e.offset + e.width); last.z = Math.max(last.z, z); }
      else slabs.push({ s: e.offset, e: e.offset + e.width, z, sd: sideOf(geoms, e) });
    }
    // the corner joint: the worktop reaches the other worktop's front edge (same span as the cut list)
    for (const r of slabs) { const t = worktopSpans(p, worktopDepth).find(x => x.wallId === g.wall.id && x.s <= r.e && x.e >= r.s); if (t) { r.s = Math.min(r.s, t.s); r.e = Math.max(r.e, t.e); } }
    slabs.forEach((r, i) => out.push(onWall(`Radna_${g.wall.id}${slabs.length > 1 ? i + 1 : ''}`, 'radna', g, r.sd, r.s, r.e,
      g.th / 2, g.th / 2 + worktopDepth, r.z, r.z + worktopThickness)));
  }
  // Worktop on the wall (Project.worktopOnWall): against the wall face, on the worktop, up to the wall units.
  for (const z of wallPanels(p, worktopThickness, worktopDepth)) {
    const g = geoms[z.wallId], e = p.elements.find(x => x.wallId === z.wallId && UNDER_WORKTOP.has(x.kind));
    if (g && e) out.push(onWall(`Radna_${z.id}`, 'radna', g, sideOf(geoms, e), z.from, z.to, g.th / 2, g.th / 2 + z.thickness, z.z0, z.z1));
  }
  return out;
}

/**
 * Where the generic appliance models go in the realistic view (docs/3D.md "Generički aparati"; own parametric models, no
 * licence needed): built-in oven / microwave / hood in their niche, hob and sink with tap on the worktop. Plan point in mm of the
 * model's origin — niches: bottom centre of the carcass front plane; worktop: centre of the cut-out on the worktop top —, local
 * x across, y up, z into the room; `rot` = rotation about the vertical axis (three.js, plan x/y → x/z).
 */
export interface ApplianceSpot { node: string; kind: 'oven' | 'microwave' | 'hood' | 'hob' | 'sink' | 'fridge'; x: number; y: number; z: number; w: number; h: number; d: number; rot: number }

export function applianceSpots(p: Project, worktopThickness = 38): ApplianceSpot[] {
  const geoms = wallGeoms(p.room), out: ApplianceSpot[] = [];
  const legsOf = (e: Element) => e.legs ?? p.elements.find(x => x.wallId === e.wallId && x.legs)?.legs ?? 0;
  for (const e of p.elements) {
    const g = geoms[e.wallId];
    if (!g) continue;
    const sd = sideOf(geoms, e), z0 = e.kind === 'wall' ? e.elevation ?? 0 : legsOf(e), z1 = z0 + e.height;
    const rot = -Math.atan2(g.uy, g.ux) + (sd < 0 ? Math.PI : 0);
    const at = (kind: ApplianceSpot['kind'], along: number, out0: number, z: number, w: number, h: number, d: number) => {
      const q = wallPoint(g, e.offset + along, g.th / 2 + out0, sd);
      out.push({ node: e.label, kind, x: q.x, y: q.y, z, w, h, d, rot });
    };
    const { fronts, ovenTop } = frontLayout(e, p.rules);
    for (const f of fronts) {
      const kind = f.label === 'rerna' ? 'oven' : f.label === 'MT' ? 'microwave' : f.label === 'aspirator' ? 'hood' : null;
      if (kind) at(kind, f.x + f.w / 2, e.depth, z1 - f.y - f.h, f.w, f.h, e.depth - 20);
    }
    if (ovenTop !== null) at('oven', e.width / 2, e.depth, z1 - ovenTop, e.width - 4, ovenTop - 2, e.depth - 20);
    // On the worktop: sink over the sink unit, hob over the oven unit (the run's worktop is 600 deep from the wall face).
    const top = z1 + worktopThickness;
    if (e.kind === 'sink') at('sink', e.width / 2, 290, top, Math.min(500, e.width - 100), 0, 380);
    if (e.kind === 'oven' || e.hob) at('hob', e.width / 2, 300, top, Math.min(580, e.width - 20), 0, 520);
  }
  // Free-standing fridge: an obstacle named "Frižider…" (vodič "Samostojeći"), no carcass; the model fills its box.
  for (const o of p.room.obstacles ?? []) {
    const g = o.wallId ? geoms[o.wallId] : undefined;
    if (!g || o.kind !== 'other' || !o.label?.startsWith('Frižider')) continue;
    const sd = sideOf(geoms, o), q = wallPoint(g, (o.offset ?? 0) + o.width / 2, g.th / 2 + o.depth, sd);
    out.push({ node: o.label, kind: 'fridge', x: q.x, y: q.y, z: o.elevation ?? 0, w: o.width - 5, h: o.height ?? 1850, d: o.depth - 20, rot: -Math.atan2(g.uy, g.ux) + (sd < 0 ? Math.PI : 0) });
  }
  return out;
}

type BoxFn = (mat: Mat3, a0: number, a1: number, o0: number, o1: number, b0: number, b1: number, drawer?: number, rail?: 0 | 1 | 2, part?: string) => void;

/**
 * Carcass boards from the cut list (partBoxes: every carcass, back and drawer-bottom piece at its place), in element coordinates
 * (along 0..W, out 0 = wall .. D = front, z from the floor). Fronts come from frontLayout.
 */
function carcassBoards(p: Project, e: Element, box: BoxFn, z0: number) {
  if (e.kind === 'filler') return;
  if (e.kind === 'appliance-front') { box('aparat', 20, e.width - 20, 0, e.depth - 20, z0, z0 + e.height - 10); return; }
  for (const part of partBoxes(p, e)) part.boxes.forEach(([x0, x1, y0, y1, b0, b1], i) => box('korpus', x0, x1, y0, y1, z0 + b0, z0 + b1, part.drawers?.[i], undefined, part.pos));
  // Slides (zinc-plated steel, NL long, ending at the box front): ball-bearing = rail between carcass side and box side, at mid-height
  // of the box side; undermount = under the box side. They move with their drawer in the exploded view.
  const { slide, box: d } = drawerSet(p, e);
  const gap = slide.widthDeduct / 2;
  for (const part of partBoxes(p, e)) if (part.name === 'Stranica fioke') part.boxes.forEach(([x0, x1, , y1, b0, b1], i) => {
    const left = x0 < e.width / 2, k = part.drawers?.[i];
    if (slide.kind === 'undermount') { box('vodilica', x0, x1 + 20, y1 - d.nl, y1, z0 + b0 - 12, z0 + b0 + d.recess, k); return; }
    // Telescopic rail, generic (user 2026-11-25: "neka vodilica, ne crna traka"): outer C profile on the carcass side, middle C
    // profile, inner strip on the box side. X: offsets from the carcass face towards the box (0..gap).
    const face = left ? x0 - gap : x1 + gap, X = (a: number, b: number): [number, number] => (left ? [face + a, face + b] : [face - b, face - a]);
    const zm = z0 + (b0 + b1) / 2, rh = (slide.railHeight ?? 45) / 2, T = 1.5;
    const rail = (r: 0 | 1 | 2, mat: Mat3, a: [number, number], ya: number, yb: number, za: number, zb: number, kk?: number) => box(mat, a[0], a[1], ya, yb, za, zb, kk, r);
    const profile = (r: 0 | 1, a: number, flange: number, h: number, ya: number, yb: number) => {
      rail(r, 'vodilica', X(a, a + T), ya, yb, zm - h, zm + h, k);                 // web
      rail(r, 'vodilica', X(a, a + flange), ya, yb, zm + h - T, zm + h, k);        // top flange
      rail(r, 'vodilica', X(a, a + flange), ya, yb, zm - h, zm - h + T, k);        // bottom flange
    };
    profile(0, 0, 9, rh, y1 - d.nl, y1);                     // outer, screwed to the carcass side
    profile(1, 4.5, 4.5, rh - 5, y1 - d.nl + 15, y1 - 10);    // middle (ball cages inside)
    rail(2, 'vodilica', X(gap - T, gap), y1 - d.nl, y1, zm - rh + 9, zm + rh - 9, k); // inner, on the box side
  });
}

/** 3D handles per opening (docs/OTVARANJE.md); `box` takes front coordinates (y down from the carcass top, out from the front face). */
function handles(p: Project, e: Element, fronts: ReturnType<typeof frontLayout>['fronts'], box: (a0: number, a1: number, o0: number, o1: number, y0: number, y1: number) => void) {
  const op = openingOf(p, e), k = op?.kind ?? 'bar', up = e.kind === 'wall';
  if (k === 'push' || e.kind === 'filler') return;
  for (const f of fronts) {
    if ((f.label && f.label !== 'frižider' && f.label !== 'MSP') || f.noHandle) continue;
    if (k === 'profile') { const y = up || f.hinge === 'T' ? f.y + f.h - 20 : f.y; box(f.x, f.x + f.w, -2, 4, y, y + 20); continue; }
    const len = k === 'knob' ? 20 : (op?.spacing ?? 128) + 32, d = k === 'knob' ? 25 : 30, th = k === 'knob' ? 20 : 12;
    // lift-up front (kip): horizontal, at the bottom edge — it opens bottom → up (user 2026-11-26); drawer front: horizontal at the top
    if (!f.hinge || f.hinge === 'T') { const cx = f.x + f.w / 2, cy = f.hinge === 'T' ? f.y + f.h - Math.min(50, f.h * 0.3) : f.y + Math.min(50, f.h * 0.3); box(cx - len / 2, cx + len / 2, d - th, d, cy - th / 2, cy + th / 2); continue; }
    const hx = f.hinge === 'L' ? f.x + f.w - 40 : f.x + 40;
    const cy = e.kind === 'tall' ? f.y + f.h / 2 : up ? f.y + f.h - 40 - len / 2 : f.y + 40 + len / 2;
    box(hx - th / 2, hx + th / 2, d - th, d, cy - len / 2, cy + len / 2);
  }
}

type V3 = [number, number, number];
const FACES = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]]; // fixed along / out / up bit
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const avg = (v: V3[]): V3 => [0, 1, 2].map(k => v.reduce((s, x) => s + x[k], 0) / v.length) as V3;

/** Box faces in output space (meters, X = x, Y = up, Z = plan y), counter-clockwise seen from outside. */
function quads(b: Box3): { n: V3; v: V3[] }[] {
  const c = b.corners.map(([x, y, z]): V3 => [x / 1000, z / 1000, y / 1000]), mid = avg(c);
  return FACES.map(f => {
    let v = f.map(i => c[i]);
    let n = cross(sub(v[1], v[0]), sub(v[2], v[0]));
    if (dot(n, sub(avg(v), mid)) < 0) { v = [...v].reverse(); n = [-n[0], -n[1], -n[2]]; }
    return { n: unit(n), v };
  });
}

const num = (x: number) => (Math.abs(x) < 5e-5 ? 0 : x).toFixed(4);

/** OBJ + MTL text (the OBJ references `<name>.mtl`). */
export function toObj(boxes: Box3[], name: string): { obj: string; mtl: string } {
  const mtl = MATS.map(m => `newmtl ${m}\nKd ${MAT_COLORS[m].map(x => x.toFixed(3)).join(' ')}\nKa 0 0 0\nd 1\nillum 1\n`).join('\n');
  const lines = [`# Kroj - ${name}. Jedinice: metri, Y gore.`, `mtllib ${name}.mtl`];
  let vi = 1, ni = 1;
  boxes.forEach((b, i) => {
    lines.push(`o ${b.node}_${i + 1}`, `usemtl ${b.mat}`);
    for (const q of quads(b)) {
      for (const v of q.v) lines.push(`v ${v.map(num).join(' ')}`);
      lines.push(`vn ${q.n.map(num).join(' ')}`, `f ${[0, 1, 2, 3].map(k => `${vi + k}//${ni}`).join(' ')}`);
      vi += 4; ni += 1;
    }
  });
  return { obj: lines.join('\n') + '\n', mtl };
}

/** Binary glTF 2.0: a mesh per box, a parent node per element / wall, a material per role. */
export function toGlb(boxes: Box3[], sceneName: string): Uint8Array<ArrayBuffer> {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const accessors: object[] = [], meshes: object[] = [], nodes: { name: string; mesh?: number; children?: number[] }[] = [];
  const groups = new Map<string, number[]>();
  boxes.forEach((b, i) => {
    const p0 = pos.length * 4, n0 = nor.length * 4, i0 = idx.length * 2, mn: V3 = [Infinity, Infinity, Infinity], mx: V3 = [-Infinity, -Infinity, -Infinity];
    quads(b).forEach((q, k) => {
      for (const v of q.v) { pos.push(...v); nor.push(...q.n); v.forEach((x, j) => { mn[j] = Math.min(mn[j], x); mx[j] = Math.max(mx[j], x); }); }
      idx.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3);
    });
    const a = accessors.length;
    accessors.push({ bufferView: 0, byteOffset: p0, componentType: 5126, count: 24, type: 'VEC3', min: mn, max: mx },
      { bufferView: 1, byteOffset: n0, componentType: 5126, count: 24, type: 'VEC3' },
      { bufferView: 2, byteOffset: i0, componentType: 5123, count: 36, type: 'SCALAR' });
    meshes.push({ name: `${b.node}_${i + 1}`, primitives: [{ attributes: { POSITION: a, NORMAL: a + 1 }, indices: a + 2, material: MATS.indexOf(b.mat) }] });
    groups.set(b.node, [...(groups.get(b.node) ?? []), nodes.length]);
    nodes.push({ name: `${b.node}_${b.mat}_${i + 1}`, mesh: meshes.length - 1 });
  });
  const roots = [...groups].map(([name, children]) => (nodes.push({ name, children }), nodes.length - 1));
  const posB = new Float32Array(pos), norB = new Float32Array(nor), idxB = new Uint16Array(idx);
  const idxLen = Math.ceil(idxB.byteLength / 4) * 4;
  const bin = new Uint8Array(posB.byteLength + norB.byteLength + idxLen);
  bin.set(new Uint8Array(posB.buffer), 0); bin.set(new Uint8Array(norB.buffer), posB.byteLength); bin.set(new Uint8Array(idxB.buffer), posB.byteLength + norB.byteLength);
  const gltf = {
    asset: { version: '2.0', generator: 'Kroj' }, scene: 0, scenes: [{ name: sceneName, nodes: roots }], nodes, meshes, accessors,
    materials: MATS.map(m => ({ name: m, pbrMetallicRoughness: { baseColorFactor: [...MAT_COLORS[m], 1], metallicFactor: 0, roughnessFactor: 0.6 } })),
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posB.byteLength, target: 34962 },
      { buffer: 0, byteOffset: posB.byteLength, byteLength: norB.byteLength, target: 34962 },
      { buffer: 0, byteOffset: posB.byteLength + norB.byteLength, byteLength: idxB.byteLength, target: 34963 },
    ],
  };
  let json = new TextEncoder().encode(JSON.stringify(gltf));
  const pad = (4 - (json.length % 4)) % 4;
  if (pad) { const j = new Uint8Array(json.length + pad).fill(0x20); j.set(json); json = j; }
  const glb = new Uint8Array(12 + 8 + json.length + 8 + bin.length), dv = new DataView(glb.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
  dv.setUint32(12, json.length, true); dv.setUint32(16, 0x4e4f534a, true); glb.set(json, 20);
  dv.setUint32(20 + json.length, bin.length, true); dv.setUint32(24 + json.length, 0x004e4942, true); glb.set(bin, 28 + json.length);
  return glb;
}

const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Collada 1.4.1 (SketchUp, older tools): a geometry per box, a node per element / wall, a material per role. */
export function toDae(boxes: Box3[], sceneName: string): string {
  const effects = MATS.map(m => `<effect id="${m}-fx"><profile_COMMON><technique sid="t"><lambert><diffuse><color>${MAT_COLORS[m].join(' ')} 1</color></diffuse></lambert></technique></profile_COMMON></effect>`);
  const materials = MATS.map(m => `<material id="${m}" name="${m}"><instance_effect url="#${m}-fx"/></material>`);
  const geoms: string[] = [], groups = new Map<string, string[]>();
  boxes.forEach((b, i) => {
    const id = `g${i + 1}`, q = quads(b);
    const pos = q.flatMap(f => f.v.flat()).map(num).join(' '), nor = q.flatMap(f => f.n).map(num).join(' ');
    const p = q.flatMap((_, k) => [0, 1, 2, 3].map(j => `${4 * k + j} ${k}`)).join(' ');
    geoms.push(`<geometry id="${id}" name="${xmlEsc(b.node)}_${i + 1}"><mesh>`
      + `<source id="${id}-p"><float_array id="${id}-pa" count="72">${pos}</float_array><technique_common><accessor source="#${id}-pa" count="24" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>`
      + `<source id="${id}-n"><float_array id="${id}-na" count="18">${nor}</float_array><technique_common><accessor source="#${id}-na" count="6" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>`
      + `<vertices id="${id}-v"><input semantic="POSITION" source="#${id}-p"/></vertices>`
      + `<polylist material="m" count="6"><input semantic="VERTEX" source="#${id}-v" offset="0"/><input semantic="NORMAL" source="#${id}-n" offset="1"/><vcount>4 4 4 4 4 4</vcount><p>${p}</p></polylist>`
      + `</mesh></geometry>`);
    groups.set(b.node, [...(groups.get(b.node) ?? []),
      `<node name="${xmlEsc(b.node)}_${b.mat}_${i + 1}"><instance_geometry url="#${id}"><bind_material><technique_common><instance_material symbol="m" target="#${b.mat}"/></technique_common></bind_material></instance_geometry></node>`]);
  });
  const nodes = [...groups].map(([n, c]) => `<node name="${xmlEsc(n)}">${c.join('')}</node>`);
  return `<?xml version="1.0" encoding="utf-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
<asset><contributor><authoring_tool>Kroj</authoring_tool></contributor><unit name="meter" meter="1"/><up_axis>Y_UP</up_axis></asset>
<library_effects>${effects.join('')}</library_effects>
<library_materials>${materials.join('')}</library_materials>
<library_geometries>${geoms.join('\n')}</library_geometries>
<library_visual_scenes><visual_scene id="scene" name="${xmlEsc(sceneName)}">${nodes.join('\n')}</visual_scene></library_visual_scenes>
<scene><instance_visual_scene url="#scene"/></scene>
</COLLADA>
`;
}
