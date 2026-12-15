// SVG plan renderer (viewBox in mm). Used read-only by Quick start and interactively by the editor,
// which passes the view box, selection and pointer handlers.
import {
  armB, blindSpan, isHung, isL, hasHingedDoors, hingeOf, interiorSide, lAtEnd, lFronts, planDimensions, verticalRange, roomWalls, sideOf, wallGeoms, wallPoint, type Element, type Placement, type Point, type Project, type Unit, type WallGeom,
} from 'engine';
import { forwardRef, type SVGProps } from 'react';
import type { Underlay } from './underlay';
import { KoteLayer, PAPER_REAL, RealArt } from './PlanArt';
import { fmt, INSTALLATION_MARK, kindName, OBSTACLE_NAME, ownName } from './labels';

export type SelKind = 'wall' | 'el' | 'obs' | 'opening' | 'inst';
export interface Selection { kind: SelKind; id: string }
export interface ViewBox { x: number; y: number; w: number; h: number }

// Plan texts: centred on their point, never catch the pointer (the item under them does). Attributes, not classes, so the
// plan also draws right as a standalone SVG picture (PDF offer: quotePdf.ts).
export const MONO = "'IBM Plex Mono', ui-monospace, monospace", SANS = "'IBM Plex Sans', system-ui, sans-serif";
const TEXT = { dominantBaseline: 'central', textAnchor: 'middle', pointerEvents: 'none' } as const;
const LABEL = { ...TEXT, fontFamily: MONO, fontWeight: 600 }, MARK = { ...TEXT, fontFamily: MONO, fontWeight: 700 }, OBS = { ...TEXT, fontFamily: SANS, fontWeight: 600 };
const KIND_FILL: Record<string, string> = {
  'corner-blind': '#EADBC4', 'corner-l': '#EADBC4', base: '#EADBC4', drawer: '#EADBC4', sink: '#C9DAF2', 'appliance-front': '#EADBC4',
  oven: '#3A3936', filler: '#E0CCAD', tall: '#D6BE98', wall: 'rgba(46,107,78,0.10)',
};
const ACCENT = '#2E6B4E', BAD = '#C0262D', INK = '#1C1B19';
const GRID_EXTENT = 200_000; // mm; more than the max zoom-out (40 m view)

/** View box that fits all walls (or a default 4.8 × 3.6 m area) with a margin. */
export function fitView(project: Project, pad = 700): ViewBox {
  const pts = roomWalls(project.room).flatMap(w => [w.a, w.b]);
  if (!pts.length) return { x: -700, y: -700, w: 4800, h: 3600 };
  const x0 = Math.min(...pts.map(p => p.x)) - pad, x1 = Math.max(...pts.map(p => p.x)) + pad;
  const y0 = Math.min(...pts.map(p => p.y)) - pad, y1 = Math.max(...pts.map(p => p.y)) + pad;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

interface Props extends Omit<SVGProps<SVGSVGElement>, 'ref'> {
  project: Project;
  view: ViewBox;
  unit?: Unit;
  showWallUnits?: boolean;
  /** Lower units on the plan (rail „Donji elementi“); hidden + wall units shown = Kote measure the wall units (design KoteGornji). */
  showFloorUnits?: boolean;
  selection?: Selection | null;
  bad?: Set<string>;
  /** Drop preview; `inWall` items (window, door, installation) sit in the wall thickness. */
  /** Where a dragged / armed item would land: on a wall (placement) or, for a free obstacle, its top-left corner (at). */
  ghost?: { placement?: Placement; at?: Point; width: number; depth: number; inWall?: boolean; el?: Element } | null;
  draft?: { from: Point; to: Point } | null;
  /** Pointer down on an item (select / start drag). Absent → read-only plan. */
  onItemDown?: (sel: Selection, ev: React.PointerEvent) => void;
  /** Pointer enters (sel) or leaves (null) an item; for the help card. */
  onItemHover?: (sel: Selection | null) => void;
  interactive?: boolean;
  /** Millimetres per screen pixel, so labels and strokes get the reference's pixel sizes (design/screens/Main.html). */
  px?: number;
  /** Imported apartment plan drawn under everything (underlay.ts). */
  underlay?: Underlay | null;
  /** Pointer down on a corner handle of the selected wall (drag the corner). */
  onCornerDown?: (corner: Point, ev: React.PointerEvent) => void;
  /** Shared session: units the other side just changed (outlined in that person's colour, pulsing) and where they were (dashed). */
  remote?: { ids: string[]; color: string; was: Element[] } | null;
  /** Realni view (design/BRIEF_2D_PLAN.md): the drawing goes under the items, which stay only for clicks and selection. */
  real?: boolean;
  /** Kote layer: dimension chains outside the walls + clearances; replaces the wall length labels. */
  kote?: boolean;
  /** A drawing sheet (Nacrti Prezentacija, PDF offer): white paper, no editor grid, no wall corner handles. */
  sheet?: boolean;
  /** Nacrti switches: unit numbers (Brojevi), room door swings (Smer otvaranja), installation markers (Instalacije). Default on. */
  labels?: boolean; swings?: boolean; installations?: boolean;
}

/** Hinge at the end of the opening? Seen from the room, left = wall start when the room is on side +1; no hinge = at the start. */
export const doorHingeAtEnd = (o: { hinge?: 'L' | 'R' }, side: 1 | -1) => (o.hinge ? (o.hinge === 'R') === (side > 0) : false);

export const Plan = forwardRef<SVGSVGElement, Props>(function Plan(
  { project, view, unit = 'mm', showWallUnits = true, showFloorUnits = true, selection, bad, ghost, draft, onItemDown, onItemHover, interactive, px, underlay, onCornerDown, remote, real, kote, sheet, labels = true, swings = true, installations = true, ...svgProps }, ref,
) {
  const room = project.room;
  const geoms = wallGeoms(room);
  const walls = roomWalls(room).filter(w => !w.island); // the island line is not drawn, only its units
  const P = px ?? view.w / 822; // mm per screen pixel
  const fs = 11 * P; // reference label size: 11 px
  const isSel = (kind: SelKind, id: string) => selection?.kind === kind && selection.id === id;
  const down = (sel: Selection) => (onItemDown ? (ev: React.PointerEvent) => { ev.stopPropagation(); onItemDown(sel, ev); } : undefined);
  const cls = onItemDown ? 'cursor-grab active:cursor-grabbing' : undefined;
  const on = (sel: Selection) => ({
    onPointerDown: down(sel),
    onPointerEnter: onItemHover && (() => onItemHover(sel)),
    onPointerLeave: onItemHover && (() => onItemHover(null)),
  });
  /** Group in wall coordinates: x along the axis from `a`, y along the normal. */
  const onWall = (g: WallGeom) => `translate(${g.ax} ${g.ay}) rotate(${(Math.atan2(g.uy, g.ux) * 180) / Math.PI})`;

  const wallUnits = project.elements.filter(isHung); // + upper filler / side mask
  const upChain = !showFloorUnits && showWallUnits;
  /**
   * Ugaoni L (design UgaoniL): L outline over both walls, drawn square from wall A's face (a corner off 90° is covered by a mask),
   * label in the corner square, doors as thick lines along the inner L, the side door's dashed swing around its hinges with the
   * bi-fold door folded beside it, white circle = bi-fold hinges.
   */
  /** L frame of a Ugaoni L: origin in the wall corner, u along arm A, v along arm B; `outline` = the L path (also the drop ghost). */
  const lFrame = (e: Element, g: WallGeom) => {
    const side = sideOf(geoms, e), end = lAtEnd(e), A = e.width, B = armB(e), D = e.depth;
    const o = wallPoint(g, end ? e.offset + A : e.offset, g.th / 2, side), u = end ? { x: -g.ux, y: -g.uy } : { x: g.ux, y: g.uy }, v = { x: g.nx * side, y: g.ny * side };
    const L = (a: number, b: number) => ({ x: o.x + u.x * a + v.x * b, y: o.y + u.y * a + v.y * b }), pt = (a: number, b: number) => { const q = L(a, b); return `${q.x} ${q.y}`; };
    return { A, B, D, u, v, L, pt, outline: `M${pt(0, 0)}L${pt(A, 0)}L${pt(A, D)}L${pt(D, D)}L${pt(D, B)}L${pt(0, B)}Z` };
  };
  const lShape = (e: Element, g: WallGeom) => {
    const { A, B, D, u, v, L, pt, outline } = lFrame(e, g);
    const F = (k: 'A' | 'B', a: number, b: number) => (k === 'A' ? pt(a, b) : pt(b, a));
    const selected = isSel('el', e.id), wrong = bad?.has(e.id), theirs = remote?.ids.includes(e.id);
    const doors = lFronts(project, e), s = doors.find(d => d.side)!, f = doors.find(d => !d.side)!, len = (k: 'A' | 'B') => (k === 'A' ? A : B);
    const c = L(D / 2, D / 2), lw = 3.5 * P, open = { k: s.arm, at: len(s.arm) }, up = e.kind === 'wall'; // Ugaoni L gornji: dashed, as wall units
    return (
      <g key={e.id} {...on({ kind: 'el', id: e.id })} className={cls}>
        <title>{`${e.label} · ${kindName(e)} ${A} × ${B}${ownName(e)}`}</title>
        <path d={outline}
          fill={real ? (selected ? 'rgba(46,107,78,0.12)' : wrong ? 'rgba(192,38,45,0.16)' : 'transparent') : wrong ? '#F6D5D3' : selected ? '#E2EFE6' : KIND_FILL[e.kind]}
          stroke={theirs ? remote!.color : selected ? ACCENT : wrong ? BAD : real ? 'transparent' : up ? ACCENT : INK} strokeWidth={(theirs ? 3 : selected ? 2.5 : wrong ? 2 : up ? 1.5 : 1.2) * P}
          strokeDasharray={up && !selected && !wrong && !theirs ? `${4 * P} ${3 * P}` : undefined} />
        {!real && <>
          <text x={c.x} y={c.y - 6 * P} {...LABEL} fontSize={fs} fill={up ? '#1D4632' : INK}>{e.label}</text>
          <text x={c.x} y={c.y + 7 * P} {...LABEL} fontSize={8 * P} fontWeight={400} fill="#5F5A52">{up ? 'GORNJI L' : 'UGAONI L'}</text>
          {doors.map(d => <path key={d.arm} d={`M${F(d.arm, d.from, D)}L${F(d.arm, d.to, D)}`} stroke={INK} strokeWidth={lw} pointerEvents="none" />)}
          {swings && <g fill="none" pointerEvents="none" strokeDasharray={`${4 * P} ${3 * P}`} strokeWidth={1.2 * P}>
            {/* side door at 90° round its hinges (end of its arm), sweeping from the inner corner; the bi-fold door folded beside it */}
            <path d={`M${F(open.k, D, D)}A${s.w} ${s.w} 0 0 ${(u.x * v.y - u.y * v.x > 0) === (open.k === 'A') ? 0 : 1} ${F(open.k, open.at, D + s.w)}`} stroke={ACCENT} />
            <path d={`M${F(open.k, open.at - 6 * P, D)}L${F(open.k, open.at - 6 * P, D + f.w)}M${F(open.k, open.at - 14 * P, D)}L${F(open.k, open.at - 14 * P, D + f.w)}`} stroke={ACCENT} strokeWidth={1.6 * P} />
          </g>}
          {(() => { const q = L(D, D); return <circle cx={q.x} cy={q.y} r={4 * P} fill="#FFFFFF" stroke={INK} strokeWidth={1.2 * P} pointerEvents="none" />; })()}
          {(() => { const q = open.k === 'A' ? L(open.at + 6 * P, D + s.w * 0.7) : L(D + s.w * 0.7, open.at + 6 * P); return <text x={q.x} y={q.y} {...TEXT} textAnchor="start" fontFamily={MONO} fontSize={8 * P} fill={ACCENT}>krilo na krilo</text>; })()}
        </>}
      </g>
    );
  };
  const unitRect = (e: Element) => {
    const g = geoms[e.wallId];
    if (!g) return null;
    if (isL(e)) return lShape(e, g);
    const side = sideOf(geoms, e), up = isHung(e);
    const selected = isSel('el', e.id), wrong = bad?.has(e.id), theirs = remote?.ids.includes(e.id);
    // Stacked wall units (engine stackAbove): the one on top is its own unit — full outline at its own depth (it may stand out
    // in front of the one under it), but it takes clicks only in the strip at the wall and where it stands out; the one under
    // keeps the rest for its label and clicks, so both stay selectable on the plan.
    const along = (o: Element) => o !== e && o.wallId === e.wallId && sideOf(geoms, o) === side && o.offset < e.offset + e.width && e.offset < o.offset + o.width;
    const below = up ? wallUnits.find(o => along(o) && verticalRange(o)[1] <= (e.elevation ?? 0)) : undefined;
    const under = up && wallUnits.some(o => along(o) && (o.elevation ?? 0) >= verticalRange(e)[1]);
    const d = e.depth;
    const x = g.offA + e.offset, y = side > 0 ? g.th / 2 : -(g.th / 2 + d);
    /** Rectangle from `a` to `b` mm out from the wall face. */
    const band = (a: number, b: number) => ({ x, y: side > 0 ? g.th / 2 + a : -(g.th / 2 + b), width: e.width, height: b - a });
    const hits = below ? [band(0, Math.min(d, below.depth) / 2), ...(d > below.depth ? [band(below.depth, d)] : [])] : [];
    // Label along the wall, centred; wall units put it at the wall edge (design: align-self flex-start for side +1, padding 2px).
    const ly = under ? (side > 0 ? y + e.depth / 2 + 9.5 * P : y + e.depth / 2 - 9.5 * P) : up ? (side > 0 ? y + 9.5 * P : y + d - 9.5 * P) : y + e.depth / 2;
    return (
      <g key={e.id} {...on({ kind: 'el', id: e.id })} className={cls}>
        <title>{`${e.label} · ${kindName(e)} ${e.width}${ownName(e)}`}</title>
        <g transform={onWall(g)}>
          <rect x={x} y={y} width={e.width} height={d} pointerEvents={below ? 'none' : undefined}
            fill={below ? 'none' : real ? (selected ? 'rgba(46,107,78,0.12)' : wrong ? 'rgba(192,38,45,0.16)' : 'transparent')
              : wrong ? (up ? 'rgba(192,38,45,0.12)' : '#F6D5D3') : selected && !up ? '#E2EFE6' : KIND_FILL[e.kind]}
            stroke={theirs ? remote!.color : selected ? ACCENT : wrong ? BAD : real ? 'transparent' : up ? ACCENT : INK} strokeWidth={(theirs ? 3 : selected ? 2.5 : wrong ? 2 : up ? 1.5 : 1.2) * P}
            strokeDasharray={up && !selected && !wrong && !theirs ? `${4 * P} ${3 * P}` : undefined} />
          {hits.map((h, i) => <rect key={i} {...h} fill="transparent" />)}
          {theirs && <rect x={x} y={y} width={e.width} height={d} fill="none" stroke={remote!.color} vectorEffect="non-scaling-stroke" pointerEvents="none" className="remote-pulse" />}
          {!real && <text x={x + e.width / 2} y={ly} {...LABEL} fontSize={fs}
            fill={e.kind === 'oven' && !selected && !wrong ? '#FFFFFF' : up ? '#1D4632' : INK}>{e.label}{e.width >= 300 ? ` · ${fmt(e.width, unit)}` : ''}</text>}
        </g>
        {!real && hasHingedDoors(e) && swing(e, g, side, up)}
      </g>
    );
  };

  /** Door leaves opened 45° from the hinge side, in front of the unit (docs/EDITOR_2D.md). Front view: left = wall start when side is +1. */
  const swing = (e: Element, g: WallGeom, side: 1 | -1, up: boolean) => {
    const hinge = hingeOf(e);
    if (hinge === 'none' || hinge === 'down') return null; // the plan draws no swing for the dishwasher front (design)
    // design: corner leaf = min(600, w) on the open side, away from the blind part (engine blindSpan; lower and wall corner, either corner)
    const bs = blindSpan(e), dw = bs ? Math.min(600, e.width) : e.width, [x0, x1] = !bs ? [0, e.width] : bs[0] === 0 ? [e.width - dw, e.width] : [0, dw];
    const face = g.th / 2 + e.depth;
    const pt = (fx: number, out: number) => `${g.offA + e.offset + (side > 0 ? fx : e.width - fx)} ${side * (face + out)}`;
    const leaf = (hx: number, dir: 1 | -1, w: number) => { const l = w * 0.6 * Math.SQRT1_2; return `M${pt(hx, 0)}L${pt(hx + dir * l, l)}`; };
    const w = x1 - x0;
    const d = hinge === 'LR' ? leaf(x0, 1, w / 2) + leaf(x1, -1, w / 2) : hinge === 'L' ? leaf(x0, 1, w) : leaf(x1, -1, w);
    return <path transform={onWall(g)} d={d} fill="none" stroke={up ? ACCENT : INK} strokeWidth={(up ? 1 : 1.4) * P} pointerEvents="none" />;
  };


  return (
    <svg ref={ref} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="img" fontFamily={SANS} className={interactive ? 'block size-full touch-none overflow-hidden rounded-[7px] select-none' : 'block h-auto w-full'}
      aria-label={`Tlocrt: ${walls.length} zidova, ${project.elements.map(e => `${e.label} ${kindName(e)} ${e.width}`).join(', ')}`}
      {...svgProps}>
      <defs>
        {/* 100 mm squares (user 2026-11-30: "mreža sitnija"), every 500 mm a stronger line; zoomed far out only the 500 mm lines. */}
        <pattern id="grid100" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#EFEBE4" strokeWidth={view.w / 1100} /></pattern>
        <pattern id="grid500" width="500" height="500" patternUnits="userSpaceOnUse"><path d="M500 0H0V500" fill="none" stroke="#E4DFD5" strokeWidth={view.w / 900} /></pattern>
        <pattern id="hatch" width={8 * P} height={8 * P} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={8 * P} height={8 * P} fill="#EDE9E1" /><rect width={4 * P} height={8 * P} fill="#CFC8BB" />
        </pattern>
        <pattern id="chimney" width={8 * P} height={8 * P} patternUnits="userSpaceOnUse" patternTransform="rotate(135)">
          <rect width={8 * P} height={8 * P} fill="#E4DED2" /><rect width={4 * P} height={8 * P} fill="#B8AFA0" />
        </pattern>
        <pattern id="radiator" width={7 * P} height={7 * P} patternUnits="userSpaceOnUse">
          <rect width={7 * P} height={7 * P} fill="#D3D6D9" /><rect width={2 * P} height={7 * P} fill="#8A8F96" />
        </pattern>
        <filter id="marker-shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy={P} stdDeviation={1.5 * P} floodOpacity="0.25" /></filter>
      </defs>
      {/* Background far beyond the view box, so the grid also fills letterboxed edges and stays while panning. */}
      <rect x={-GRID_EXTENT} y={-GRID_EXTENT} width={2 * GRID_EXTENT} height={2 * GRID_EXTENT} fill={sheet ? '#FFFFFF' : real ? PAPER_REAL : '#FAF8F4'} />
      <g opacity={sheet ? 0 : real ? 0.35 : 1}>
        {view.w <= 12000 && <rect x={-GRID_EXTENT} y={-GRID_EXTENT} width={2 * GRID_EXTENT} height={2 * GRID_EXTENT} fill="url(#grid100)" />}
        <rect x={-GRID_EXTENT} y={-GRID_EXTENT} width={2 * GRID_EXTENT} height={2 * GRID_EXTENT} fill="url(#grid500)" />
      </g>
      {underlay && <image href={underlay.src} x={underlay.x} y={underlay.y} width={underlay.w} height={underlay.h} opacity={underlay.opacity} preserveAspectRatio="none" pointerEvents="none" />}
      {real && <RealArt project={project} P={P} showWallUnits={showWallUnits} showFloorUnits={showFloorUnits} labels={labels} swings={swings} />}

      {walls.map(w => {
        const g = geoms[w.id];
        const sel = isSel('wall', w.id);
        return (
          <g key={w.id} {...on({ kind: 'wall', id: w.id })} className={cls}>
            <title>{`Zid ${w.id} · ${fmt(g.inner, unit)}`}</title>
            <line x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke={sel ? (real ? 'rgba(46,107,78,0.55)' : ACCENT) : real ? 'transparent' : INK} strokeWidth={w.thickness} strokeLinecap="square" />
          </g>
        );
      })}

      {onCornerDown && selection?.kind === 'wall' && walls.filter(w => w.id === selection.id).flatMap(w => [w.a, w.b]).map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={7 * P} fill="#FFFFFF" stroke={ACCENT} strokeWidth={2 * P} style={{ cursor: 'move' }}
          aria-label="Ugao zida — prevuci" onPointerDown={ev => { ev.stopPropagation(); onCornerDown(c, ev); }}><title>Prevuci ugao</title></circle>
      ))}

      {room.openings.map(o => {
        const g = geoms[o.wallId];
        if (!g) return null;
        const sel = isSel('opening', o.id), wrong = bad?.has(o.id);
        const side = sideOf(geoms, o), x = g.offA + o.offset;
        const stroke = sel ? ACCENT : wrong ? BAD : INK;
        return (
          <g key={o.id} transform={onWall(g)} {...on({ kind: 'opening', id: o.id })} className={cls} opacity={real && !sel ? 0 : 1}>
            <title>{`${o.kind === 'window' ? 'Prozor' : 'Vrata'} ${o.width}`}</title>
            {o.kind === 'window'
              ? <rect x={x} y={-g.th / 2} width={o.width} height={g.th} fill="#DCE7F7" stroke={stroke} strokeWidth={(sel ? 2 : 1.5) * P} />
              : <>
                <rect x={x} y={-g.th / 2} width={o.width} height={g.th} fill="#FFFFFF" />
                <path d={`M${x} ${-g.th / 2}v${g.th}M${x + o.width} ${-g.th / 2}v${g.th}`} stroke={stroke} strokeWidth={2 * P} />
                {/* leaf (solid) and swing (dashed quarter circle): hinge at the start (L) or end (R) of the opening, into the room or out */}
                {(() => {
                  const s = o.swing === 'out' ? -side : side, r = doorHingeAtEnd(o, side), hx = r ? x + o.width : x, fx = r ? x : x + o.width;
                  return <>
                    <path d={`M${hx} ${s * g.th / 2}L${hx} ${s * (g.th / 2 + o.width)}`} stroke={INK} strokeWidth={1.5 * P} />
                    <path d={`M${hx} ${s * (g.th / 2 + o.width)}A${o.width} ${o.width} 0 0 ${(s > 0) === r ? 1 : 0} ${fx} ${s * g.th / 2}`}
                      fill="none" stroke="#5F5A52" strokeWidth={P} strokeDasharray={`${3 * P} ${3 * P}`} pointerEvents="none" />
                  </>;
                })()}
              </>}
          </g>
        );
      })}

      {(room.obstacles ?? []).map(o => {
        const sel = isSel('obs', o.id), wrong = bad?.has(o.id);
        const stroke = sel ? ACCENT : wrong ? BAD : INK, sw = (sel ? 2 : o.kind === 'radiator' ? 1 : 1.5) * P;
        const fill = o.kind === 'radiator' ? 'url(#radiator)' : o.kind === 'chimney' ? 'url(#chimney)' : o.kind === 'other' ? '#F3F1EC' : 'url(#hatch)';
        const dash = o.kind === 'other' && !sel && !wrong ? `${4 * P} ${3 * P}` : undefined;
        const name = o.label || OBSTACLE_NAME[o.kind];
        const title = <title>{`${name} ${o.id} · ${o.width}×${o.depth}`}</title>;
        if (o.x !== undefined && o.y !== undefined) {
          return (
            <g key={o.id} {...on({ kind: 'obs', id: o.id })} className={cls}>
              {title}
              <rect x={o.x} y={o.y} width={o.width} height={o.depth} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
              <text x={o.x + o.width / 2} y={o.y + o.depth / 2} {...OBS} fontSize={10 * P} fill={INK}>{name}</text>
            </g>
          );
        }
        const g = o.wallId ? geoms[o.wallId] : undefined;
        if (!g) return null;
        const side = sideOf(geoms, o);
        return (
          <g key={o.id} transform={onWall(g)} {...on({ kind: 'obs', id: o.id })} className={cls}>
            {title}
            <rect x={g.offA + (o.offset ?? 0)} y={side > 0 ? g.th / 2 : -(g.th / 2 + o.depth)} width={o.width} height={o.depth} fill={fill} stroke={stroke} strokeWidth={sw} />
            {o.kind === 'chimney' && <text x={g.offA + (o.offset ?? 0) + o.width / 2} y={side > 0 ? g.th / 2 + o.depth / 2 : -(g.th / 2 + o.depth / 2)} {...OBS} fontSize={10 * P} fill={INK}>Dimnjak</text>}
          </g>
        );
      })}

      {/* design order: lower, tall, then upper units */}
      {showFloorUnits && project.elements.filter(e => !isHung(e) && e.kind !== 'tall').map(unitRect)}
      {project.elements.filter(e => e.kind === 'tall').map(unitRect)}
      {(showWallUnits ? [...wallUnits].sort((a, b) => (a.elevation ?? 0) - (b.elevation ?? 0)) : []).map(unitRect)}

      {kote && <KoteLayer project={project} dims={planDimensions(project, upChain ? 'up' : 'low')} P={P} real={!!real} unit={unit} upper={upChain} />}

      {installations && room.installations.map(i => {
        const g = geoms[i.wallId];
        if (!g) return null;
        const [letter, bg, fg] = INSTALLATION_MARK[i.kind];
        const p = wallPoint(g, i.offset, g.th / 2 + 90, sideOf(geoms, i));
        const sel = isSel('inst', i.id);
        return (
          <g key={i.id} {...on({ kind: 'inst', id: i.id })} className={cls}>
            {!onItemHover && <title>{`${i.id} · ${fmt(i.offset, unit)} od početka zida · h ${fmt(i.height, unit)}`}</title>} {/* the editor shows its own card */}
            <circle cx={p.x} cy={p.y} r={10 * P} fill={bg} stroke={sel ? ACCENT : bad?.has(i.id) ? BAD : '#FFFFFF'} strokeWidth={2 * P} filter="url(#marker-shadow)" />
            <text x={p.x} y={p.y} {...MARK} fontSize={11 * P} fill={fg}>{letter}</text>
          </g>
        );
      })}

      {!kote && walls.map(w => {
        const g = geoms[w.id], sel = isSel('wall', w.id);
        const out = -interiorSide(geoms, w.id) * (g.th / 2 + 170); // outside the room, 170 mm from the wall face
        const m = { x: g.ax + g.ux * g.L / 2 + g.nx * out, y: g.ay + g.uy * g.L / 2 + g.ny * out };
        const t = fmt(g.inner, unit), tw = (t.length * 7.3 + 8) * P, th = 17 * P;
        return (
          <g key={`dim-${w.id}`} pointerEvents="none">
            <rect x={m.x - tw / 2} y={m.y - th / 2} width={tw} height={th} rx={3 * P} fill="rgba(243,241,236,0.9)" />
            <text x={m.x} y={m.y} {...LABEL} fontSize={12 * P} fill={sel ? ACCENT : INK}>{t}</text>
          </g>
        );
      })}
      {!sheet && walls.flatMap(w => [w.a, w.b]).map((p, i) => (
        <rect key={i} x={p.x - 4 * P} y={p.y - 4 * P} width={8 * P} height={8 * P} fill="#FFFFFF" stroke={INK} strokeWidth={1.5 * P} pointerEvents="none" />
      ))}

      {remote?.was.map(e => { // the other side's unit before its edit, for a few seconds
        const g = geoms[e.wallId];
        if (!g) return null;
        const side = sideOf(geoms, e);
        return <rect key={`was-${e.id}`} transform={onWall(g)} x={g.offA + e.offset} y={side > 0 ? g.th / 2 : -(g.th / 2 + e.depth)} width={e.width} height={e.depth}
          fill="none" stroke={remote.color} strokeWidth={1.2 * P} strokeDasharray={`${4 * P} ${3 * P}`} pointerEvents="none" />;
      })}
      {ghost?.at && (
        <rect x={ghost.at.x} y={ghost.at.y} width={ghost.width} height={ghost.depth} pointerEvents="none"
          fill="rgba(140,197,162,0.25)" stroke={ACCENT} strokeWidth={2 * P} strokeDasharray={`${4 * P} ${3 * P}`} />
      )}
      {ghost?.el && geoms[ghost.el.wallId] && (
        <path d={lFrame(ghost.el, geoms[ghost.el.wallId]).outline} pointerEvents="none"
          fill="rgba(140,197,162,0.25)" stroke={ACCENT} strokeWidth={2 * P} strokeDasharray={`${4 * P} ${3 * P}`} />
      )}
      {!ghost?.el && ghost?.placement && geoms[ghost.placement.wallId] && (() => {
        const g = geoms[ghost.placement!.wallId], side = ghost.placement!.side;
        return (
          <g transform={onWall(g)} pointerEvents="none">
            <rect x={g.offA + ghost.placement!.offset} y={ghost.inWall ? -g.th / 2 : side > 0 ? g.th / 2 : -(g.th / 2 + ghost.depth)} width={ghost.width} height={ghost.inWall ? g.th : ghost.depth}
              fill="rgba(140,197,162,0.25)" stroke={ACCENT} strokeWidth={2 * P} strokeDasharray={`${4 * P} ${3 * P}`} />
          </g>
        );
      })()}

      {draft && (
        <g pointerEvents="none">
          <line x1={draft.from.x} y1={draft.from.y} x2={draft.to.x} y2={draft.to.y} stroke="rgba(46,107,78,0.55)" strokeWidth={120} />
          <text x={(draft.from.x + draft.to.x) / 2} y={(draft.from.y + draft.to.y) / 2 - fs * 1.5} {...LABEL} fontSize={fs} fill={ACCENT}>
            {fmt(Math.round(Math.hypot(draft.to.x - draft.from.x, draft.to.y - draft.from.y)), unit)}
          </text>
        </g>
      )}
    </svg>
  );
});
