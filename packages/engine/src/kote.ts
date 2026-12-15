// Kote layer of the 2D plan (design/BRIEF_2D_PLAN.md): dimension chains along the walls and clearances in front of the runs.
import { PRESETS } from './presets';
import { interiorSide, layerOf, roomWalls, sideOf, wallGeoms, wallPoint } from './geometry';
import type { Mm, Point, Project } from './types';

/** Stops along the wall (from the inner start, 0 … inner); `items[i]` = id of the unit / opening that starts at `stops[i]` (undefined for a gap). */
export interface DimChain { wallId: string; stops: Mm[]; items: (string | undefined)[]; of: 'units' | 'openings' | 'none' }
/** From the middle of a run's front straight across to the nearest wall face or other run front. */
export interface Clearance { wallId: string; side: 1 | -1; from: Point; to: Point; length: Mm; min: Mm; narrow: boolean; ids: string[] }

/** `layer` 'up' = the lower units are hidden on the plan (design KoteGornji): the chain measures the wall + tall units and no passages. */
export function planDimensions(p: Project, layer: 'low' | 'up' = 'low'): { chains: DimChain[]; clearances: Clearance[] } {
  const geoms = wallGeoms(p.room);
  const walls = roomWalls(p.room).filter(w => !w.island && geoms[w.id]);
  const floor = p.elements.filter(e => layerOf(e) !== 'up' && geoms[e.wallId]);
  const chained = layer === 'up' ? p.elements.filter(e => layerOf(e) !== 'low' && geoms[e.wallId]) : floor;
  // Wall obstacles in the chained zone: the floor zone (fridge, chimney, radiator) or, for wall units, anything reaching above 1400 (fridge, chimney, bojler).
  const inZone = (o: NonNullable<Project['room']['obstacles']>[number]) => layer === 'up' ? (o.elevation ?? 0) + (o.height ?? p.room.height) > 1400 : (o.elevation ?? 0) < 900;

  const chains: DimChain[] = walls.map(w => {
    const inner = geoms[w.id].inner;
    const units = chained.filter(e => e.wallId === w.id).map(e => ({ id: e.id, a: e.offset, b: e.offset + e.width }));
    // Wall obstacles count like units, so the free space around them is measured.
    const obs = (p.room.obstacles ?? []).filter(o => o.wallId === w.id && inZone(o)).map(o => ({ id: o.id, a: o.offset ?? 0, b: (o.offset ?? 0) + o.width }));
    const holes = p.room.openings.filter(o => o.wallId === w.id).map(o => ({ id: o.id, a: o.offset, b: o.offset + o.width }));
    const spans = [...(units.length ? units : holes), ...obs];
    const stops = [...new Set([0, inner, ...spans.flatMap(s => [s.a, s.b])].filter(v => v >= 0 && v <= inner))].sort((a, b) => a - b)
      .filter((v, i, a) => i === 0 || v - a[i - 1] > 5);
    return { wallId: w.id, stops, items: stops.map(v => spans.find(s => Math.abs(s.a - v) <= 5)?.id), of: units.length || obs.length ? 'units' : holes.length ? 'openings' : 'none' };
  });

  const { worktopDepth: top, minPassage } = PRESETS[p.presetId === 'none' ? 'workshop' : p.presetId];
  const runs = new Map<string, { wallId: string; side: 1 | -1; t0: Mm; t1: Mm; d: Mm; ids: string[] }>();
  for (const e of floor) {
    const side = sideOf(geoms, e), k = `${e.wallId}:${side}`;
    const r = runs.get(k) ?? { wallId: e.wallId, side, t0: Infinity, t1: -Infinity, d: 0, ids: [] };
    r.t0 = Math.min(r.t0, e.offset); r.t1 = Math.max(r.t1, e.offset + e.width);
    r.d = Math.max(r.d, layerOf(e) === 'low' ? Math.max(top, e.depth) : e.depth); r.ids.push(e.id);
    runs.set(k, r);
  }
  // Faces a ray can stop at: inner wall faces (full axis length) and run fronts.
  const faces = [
    ...walls.map(w => { const g = geoms[w.id], s = interiorSide(geoms, w.id); return { a: wallPoint(g, -g.offA, g.th / 2, s), b: wallPoint(g, g.L - g.offA, g.th / 2, s), wallId: w.id, run: '' }; }),
    ...[...runs].map(([k, r]) => { const g = geoms[r.wallId]; return { a: wallPoint(g, r.t0, g.th / 2 + r.d, r.side), b: wallPoint(g, r.t1, g.th / 2 + r.d, r.side), wallId: r.wallId, run: k }; }),
  ];
  const clearances: Clearance[] = [];
  if (layer === 'low') for (const [k, r] of runs) {
    const g = geoms[r.wallId], from = wallPoint(g, (r.t0 + r.t1) / 2, g.th / 2 + r.d, r.side);
    const dx = g.nx * r.side, dy = g.ny * r.side;
    let best = Infinity;
    for (const f of faces) {
      if (f.run === k || f.wallId === r.wallId) continue;
      const ex = f.b.x - f.a.x, ey = f.b.y - f.a.y, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((f.a.x - from.x) * ey - (f.a.y - from.y) * ex) / den, u = ((f.a.x - from.x) * dy - (f.a.y - from.y) * dx) / den;
      if (t > 1 && u >= -0.001 && u <= 1.001 && t < best) best = t;
    }
    if (best === Infinity) continue;
    const length = Math.round(best);
    clearances.push({ wallId: r.wallId, side: r.side, from, to: { x: from.x + dx * best, y: from.y + dy * best }, length, min: minPassage, narrow: length < minPassage, ids: r.ids });
  }
  return { chains, clearances };
}
