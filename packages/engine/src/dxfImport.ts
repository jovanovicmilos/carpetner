// DXF plan import (docs/NACRTI_I_IZVOZ.md "Uvoz"): line work of an apartment plan as segments in plan mm (Y down), for
// the 2D editor underlay at 1:1 and for snapping walls to its lines. Pure: text in, segments out.
// Also keeps the entities with their layers (room import, roomImport.ts).
// shortcut: LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, ARC only (+ TEXT positions); blocks (INSERT), splines and bulges are skipped.

/** Segment [x1, y1, x2, y2] in mm, plan orientation (DXF Y up → plan Y down). */
export type Seg = [number, number, number, number];
/** One drawn entity with its layer, points in plan mm (Y down); arcs / circles as 15° chords; TEXT = its insert point. */
export interface DxfEntity { type: string; layer: string; pts: [number, number][]; closed: boolean; text?: string }
export interface DxfPlan {
  segments: Seg[]; minX: number; minY: number; maxX: number; maxY: number; skipped: number;
  entities: DxfEntity[];
  /** LAYER table: name → ACI colour (layers used but not in the table are added with colour 7). */
  layers: Record<string, number>;
  /** $INSUNITS as written (null = missing: units unknown, mm assumed). */
  insunits: number | null;
}

// $INSUNITS → mm per drawing unit (0 = unitless: assume mm, the usual for Serbian plans).
const UNIT_MM: Record<number, number> = { 0: 1, 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 };

export function parseDxf(text: string): DxfPlan {
  const lines = text.split(/\r?\n/);
  const pairs: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([Number(lines[i].trim()), lines[i + 1].trim()]);

  let k = 1, insunits: number | null = null;
  const u = pairs.findIndex(([c, v]) => c === 9 && v === '$INSUNITS');
  if (u >= 0) { insunits = Number(pairs.find((p, i) => i > u && p[0] === 70)?.[1]); k = UNIT_MM[insunits] ?? 1; }
  const layers: Record<string, number> = {};
  pairs.forEach(([c, v], i) => { if (c === 0 && v === 'LAYER' && pairs[i + 1]?.[0] === 2) layers[pairs[i + 1][1]] = Number(pairs.slice(i + 1, i + 8).find(p => p[0] === 62)?.[1] ?? 7); });
  const entities: DxfEntity[] = [];
  const P = (x: number, y: number): [number, number] => [x * k, -y * k];

  // Entities: from "ENTITIES" to its ENDSEC; each starts at a 0 code.
  const start = pairs.findIndex(([c, v], i) => c === 2 && v === 'ENTITIES' && pairs[i - 1]?.[1] === 'SECTION');
  const out: Seg[] = [];
  let skipped = 0;
  const seg = (x1: number, y1: number, x2: number, y2: number) => out.push([x1 * k, -y1 * k, x2 * k, -y2 * k]);
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, layer: string, type: string) => {
    if (a1 <= a0) a1 += 360;
    const n = Math.max(2, Math.ceil((a1 - a0) / 15));
    entities.push({ type, layer, closed: type === 'CIRCLE', pts: Array.from({ length: n + 1 }, (_, i) => { const t = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return P(cx + r * Math.cos(t), cy + r * Math.sin(t)); }) });
    for (let i = 0; i < n; i++) {
      const t0 = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180, t1 = ((a0 + ((a1 - a0) * (i + 1)) / n) * Math.PI) / 180;
      seg(cx + r * Math.cos(t0), cy + r * Math.sin(t0), cx + r * Math.cos(t1), cy + r * Math.sin(t1));
    }
  };
  let poly: { pts: [number, number][]; closed: boolean; layer: string } | null = null; // old-style POLYLINE … VERTEX … SEQEND
  const endPoly = () => {
    if (poly) { const p = poly.pts; entities.push({ type: 'POLYLINE', layer: poly.layer, closed: poly.closed, pts: p.map(([x, y]) => P(x, y)) }); for (let i = 0; i + 1 < p.length; i++) seg(...p[i], ...p[i + 1]); if (poly.closed && p.length > 2) seg(...p[p.length - 1], ...p[0]); }
    poly = null;
  };

  for (let i = start + 1; start >= 0 && i < pairs.length;) {
    const type = pairs[i][1];
    if (pairs[i][0] !== 0) { i++; continue; }
    if (type === 'ENDSEC') break;
    let j = i + 1;
    const g: [number, string][] = [];
    while (j < pairs.length && pairs[j][0] !== 0) g.push(pairs[j++]);
    const n = (c: number) => Number(g.find(p => p[0] === c)?.[1] ?? 0);
    const layer = g.find(p => p[0] === 8)?.[1] ?? '0';
    if (type !== 'VERTEX' && type !== 'SEQEND') layers[layer] ??= 7;
    if (type === 'LINE') { seg(n(10), n(20), n(11), n(21)); entities.push({ type, layer, closed: false, pts: [P(n(10), n(20)), P(n(11), n(21))] }); }
    else if (type === 'CIRCLE') arc(n(10), n(20), n(40), 0, 360, layer, type);
    else if (type === 'ARC') arc(n(10), n(20), n(40), n(50), n(51), layer, type);
    else if (type === 'LWPOLYLINE') {
      const xs = g.filter(p => p[0] === 10).map(p => Number(p[1])), ys = g.filter(p => p[0] === 20).map(p => Number(p[1]));
      entities.push({ type, layer, closed: (n(70) & 1) === 1, pts: xs.map((x, m) => P(x, ys[m])) });
      for (let m = 0; m + 1 < xs.length; m++) seg(xs[m], ys[m], xs[m + 1], ys[m + 1]);
      if ((n(70) & 1) && xs.length > 2) seg(xs[xs.length - 1], ys[ys.length - 1], xs[0], ys[0]);
    } else if (type === 'POLYLINE') poly = { pts: [], closed: (n(70) & 1) === 1, layer };
    else if (type === 'VERTEX' && poly) poly.pts.push([n(10), n(20)]);
    else if (type === 'SEQEND') endPoly();
    else { skipped++; if (type === 'TEXT' || type === 'MTEXT') entities.push({ type, layer, closed: false, pts: [P(n(10), n(20))], text: g.find(p => p[0] === 1)?.[1] ?? '' }); }
    i = j;
  }
  endPoly();

  const xs = out.flatMap(s => [s[0], s[2]]), ys = out.flatMap(s => [s[1], s[3]]);
  const rest = { skipped, entities, layers, insunits };
  return out.length
    ? { segments: out, minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys), ...rest }
    : { segments: [], minX: 0, minY: 0, maxX: 0, maxY: 0, ...rest };
}

/** Nearest snap point on the segments within `tol` mm: an end point first, else the closest point on a line. */
export function snapToSegments(segs: Seg[], p: { x: number; y: number }, tol: number): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, bd = tol;
  for (const [x1, y1, x2, y2] of segs) for (const [x, y] of [[x1, y1], [x2, y2]]) {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bd) { bd = d; best = { x, y }; }
  }
  if (best) return best;
  bd = tol;
  for (const [x1, y1, x2, y2] of segs) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    if (!l2) continue;
    const t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / l2)), x = x1 + t * dx, y = y1 + t * dy;
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bd) { bd = d; best = { x, y }; }
  }
  return best;
}
