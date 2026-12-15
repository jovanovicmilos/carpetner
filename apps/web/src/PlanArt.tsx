// 2D plan drawing layers (design/BRIEF_2D_PLAN.md, reference design/screens/Main.html "2D plan art"):
// Realni = walls with poché, floor, units from above in their decors, sink / hob symbols; Kote = dimension chains + clearances.
// Pure drawing, never catches the pointer: Plan.tsx keeps its boxes on top for clicks, drag and selection.
import { armB, interiorSide, isHung, isL, lAtEnd, PRESETS, roomWalls, sideOf, wallGeoms, wallPoint, type Element, type Project, type Unit, type WallGeom, type planDimensions } from 'engine';
import { decorOf, worktopDecor } from './decors';
import { fmt } from './labels';
import { materialColor, WOOD as WOOD_DECORS } from './look';
import { doorHingeAtEnd, MONO } from './Plan';

const FLOOR = '#EEE8DE', WALLC = '#5A5652', TOP = '#F5F1EA', TOPL = '#D8CFC0', WOOD = '#B8874F', WOODD = '#8A6034', WOODL = '#C99A63';
export const PAPER_REAL = '#F6F3EC';
const NAME: Partial<Record<Element['kind'], string>> = {
  sink: 'SUDOPERA', oven: 'RERNA', 'appliance-front': 'MSP', 'corner-blind': 'UGAONI', drawer: 'FIOKE', base: 'DONJI', filler: 'FILER', tall: 'VISOKI', wall: 'GORNJI',
};
const deg = (g: WallGeom) => (Math.atan2(g.uy, g.ux) * 180) / Math.PI;
/** Text angle along a wall that never reads upside down. */
const readable = (ang: number) => { let a = ((ang % 360) + 360) % 360; if (a > 90 && a < 270) a -= 180; else if (a >= 270) a -= 360; return a === 90 ? -90 : a; };
const onWall = (g: WallGeom) => `translate(${g.ax} ${g.ay}) rotate(${deg(g)})`;
/** Lengths follow the mm / cm setting in both views (user 2026-12-01); Realni writes the unit after the number. */
const lenText = (v: number, real: boolean, unit: Unit) => (real ? `${fmt(v, unit)} ${unit}` : fmt(v, unit));
const TXT = { dominantBaseline: 'central', textAnchor: 'middle' } as const;

/** Tall unit front: oven / microwave, fridge or a plain door (from its front rows). */
function tallKind(e: Element): ['oven' | 'fridge' | null, string] {
  const apps = (e.front ?? []).map(r => r.appliance ?? '').filter(Boolean);
  if (apps.some(a => a.startsWith('oven'))) return ['oven', apps.some(a => a.startsWith('micro')) ? 'RERNA + MIKRO' : 'RERNA'];
  if (apps.some(a => a.startsWith('fridge'))) return ['fridge', 'FRIŽIDER'];
  return [null, 'OSTAVA'];
}

export function RealArt({ project, P, showWallUnits, showFloorUnits = true, labels = true, swings = true }: { project: Project; P: number; showWallUnits: boolean; showFloorUnits?: boolean; labels?: boolean; swings?: boolean }) {
  const room = project.room, geoms = wallGeoms(room);
  const walls = roomWalls(room).filter(w => !w.island);
  const top = PRESETS[project.presetId === 'none' ? 'workshop' : project.presetId].worktopDepth;
  const wt = worktopDecor(project.look?.worktop)?.color ?? TOP;
  const els = project.elements.filter(e => geoms[e.wallId] && (showFloorUnits || isHung(e) || e.kind === 'tall'));
  const solidUp = showWallUnits && !showFloorUnits; // design KoteGornji: with the lower units hidden the wall units are drawn solid
  /** Rectangle in wall coordinates: along t0…t1 (from the inner start), o0…o1 out from the axis on side s. */
  const R = (g: WallGeom, s: 1 | -1, t0: number, t1: number, o0: number, o1: number, props: React.SVGProps<SVGRectElement>) =>
    <rect x={g.offA + t0} y={s > 0 ? o0 : -o1} width={t1 - t0} height={o1 - o0} {...props} />;
  const C = (g: WallGeom, s: 1 | -1, t: number, o: number, r: number, props: React.SVGProps<SVGCircleElement>) => <circle cx={g.offA + t} cy={s * o} r={r} {...props} />;
  const L = (g: WallGeom, s: 1 | -1, t0: number, o0: number, t1: number, o1: number, props: React.SVGProps<SVGPathElement>) =>
    <path d={`M${g.offA + t0} ${s * o0}L${g.offA + t1} ${s * o1}`} {...props} />;
  const depthOf = (e: Element) => (e.kind === 'tall' ? e.depth : Math.max(top, e.depth));
  /** Ugaoni L outline in plan coordinates at depth d, grown by m (shadow): both arms from the wall corner (as Plan.tsx lShape). */
  const lPath = (e: Element, g: WallGeom, d: number, m = 0) => {
    const s = sideOf(geoms, e), end = lAtEnd(e), A = e.width + m, B = armB(e) + m, D = d + m;
    const o = wallPoint(g, end ? e.offset + e.width : e.offset, g.th / 2, s), u = end ? { x: -g.ux, y: -g.uy } : { x: g.ux, y: g.uy }, v = { x: g.nx * s, y: g.ny * s };
    const pt = (a: number, b: number) => `${o.x + u.x * a + v.x * b} ${o.y + u.y * a + v.y * b}`;
    return `M${pt(0, 0)}L${pt(A, 0)}L${pt(A, D)}L${pt(D, D)}L${pt(D, B)}L${pt(0, B)}Z`;
  };

  return (
    <g pointerEvents="none">
      <defs><pattern id="ktile" width="600" height="600" patternUnits="userSpaceOnUse"><path d="M600 0H0V600" fill="none" stroke="#E3DBCD" strokeWidth={P} /></pattern></defs>
      {walls.length >= 3 && (() => { const d = `M${walls.map(w => `${w.a.x} ${w.a.y}`).join('L')}Z`; return <><path d={d} fill={FLOOR} /><path d={d} fill="url(#ktile)" /></>; })()}
      {/* soft shadows of everything standing on the floor */}
      {els.filter(e => !isHung(e)).map(e => {
        const g = geoms[e.wallId], s = sideOf(geoms, e), d = depthOf(e);
        if (e.kind === 'corner-l') return <g key={`sh-${e.id}`}>{[[45, 0.05], [28, 0.07], [14, 0.08]].map(([m, a]) => <path key={m} d={lPath(e, g, d, m)} fill={`rgba(40,30,20,${a})`} />)}</g>;
        return <g key={`sh-${e.id}`} transform={onWall(g)}>{[[45, 0.05], [28, 0.07], [14, 0.08]].map(([m, a]) =>
          <g key={m}>{R(g, s, e.offset - m * 0.3, e.offset + e.width + m * 0.3, g.th / 2, g.th / 2 + d + m, { fill: `rgba(40,30,20,${a})` })}</g>)}</g>;
      })}
      {walls.map(w => <line key={w.id} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke={WALLC} strokeWidth={w.thickness} strokeLinecap="square" />)}
      {room.openings.map(o => {
        const g = geoms[o.wallId];
        if (!g) return null;
        const x0 = g.offA + o.offset, x1 = x0 + o.width, h = g.th / 2;
        const jambs = (c: string, sw: number) => <path d={`M${x0} ${-h}V${h}M${x1} ${-h}V${h}`} stroke={c} strokeWidth={sw} />;
        if (o.kind === 'window') return (
          <g key={o.id} transform={onWall(g)}>
            <path d={`M${x0} 0H${x1}`} stroke="#FBFAF6" strokeWidth={g.th + 2} />
            <path d={`M${x0} ${-h}H${x1}M${x0} ${h}H${x1}`} stroke={WOOD} strokeWidth={3.2 * P} />
            <path d={`M${x0} 0H${x1}`} stroke="#8FB3D1" strokeWidth={2 * P} />
            {jambs(WOODD, 2 * P)}
          </g>
        );
        const side = sideOf(geoms, o), s = o.swing === 'out' ? -side : side, r = doorHingeAtEnd(o, side), hx = r ? x1 : x0, fx = r ? x0 : x1;
        return (
          <g key={o.id} transform={onWall(g)}>
            <path d={`M${x0} 0H${x1}`} stroke={FLOOR} strokeWidth={g.th + 2} />
            {/* wooden leaf 40 mm, opened 90°, dashed swing */}
            {swings && <rect x={r ? hx - 40 : hx} y={s > 0 ? h : -(h + o.width)} width={40} height={o.width} fill={WOOD} stroke={WOODD} strokeWidth={P} />}
            {swings && <path d={`M${hx} ${s * (h + o.width)}A${o.width} ${o.width} 0 0 ${(s > 0) === r ? 1 : 0} ${fx} ${s * h}`} fill="none" stroke="#8A8378" strokeWidth={1.2 * P} strokeDasharray={`${5 * P} ${4 * P}`} />}
            {jambs(WALLC, 1.6 * P)}
          </g>
        );
      })}
      {els.map(e => {
        const g = geoms[e.wallId], s = sideOf(geoms, e), h = g.th / 2, t = e.offset, w = e.width;
        if (isHung(e) && solidUp) { // wall units and the upper filler / side mask
          const lc = isL(e) ? (lAtEnd(e) ? wallPoint(g, t + w - e.depth / 2, h + e.depth / 2, s) : wallPoint(g, t + e.depth / 2, h + e.depth / 2, s)) : wallPoint(g, t + w / 2, h + e.depth / 2, s);
          return (
            <g key={e.id}>
              {isL(e) ? <path d={lPath(e, g, e.depth)} fill="#EFE3CF" stroke="#7A5A3A" strokeWidth={1.2 * P} />
                : <g transform={onWall(g)}>{R(g, s, t, t + w, h, h + e.depth, { fill: '#EFE3CF', stroke: '#7A5A3A', strokeWidth: 1.2 * P })}{L(g, s, t, h + e.depth - 6, t + w, h + e.depth - 6, { stroke: '#C9B48F', strokeWidth: 2 * P })}</g>}
              {labels && <text x={lc.x} y={lc.y + 3.5 * P} {...TXT} transform={`rotate(${readable(deg(g))} ${lc.x} ${lc.y + 3.5 * P})`} fontFamily={MONO} fontSize={9.5 * P} fontWeight={700} fill="#5C4024">{e.label}{e.ownFront ? " ◆" : ""}</text>}
            </g>
          );
        }
        if (e.kind === 'wall' && isL(e)) return showWallUnits ? <path key={e.id} d={lPath(e, g, e.depth)} fill="none" stroke="#7A5A3A" strokeWidth={1.1 * P} strokeDasharray={`${6 * P} ${4 * P}`} opacity={0.75} /> : null;
        if (isHung(e)) return showWallUnits ? <g key={e.id} transform={onWall(g)}>{R(g, s, t + 6, t + w - 6, h + 6, h + e.depth,
          { fill: 'none', stroke: '#7A5A3A', strokeWidth: 1.1 * P, strokeDasharray: `${6 * P} ${4 * P}`, opacity: 0.75 })}</g> : null;
        if (e.kind === 'tall') {
          const m = project.materials[e.materials.front], col = materialColor(m);
          const wood = decorOf(m?.name)?.kind === 'wood' || Object.keys(WOOD_DECORS).some(k => m?.name.includes(k));
          const [app, name] = tallKind(e), d = e.depth, c = wallPoint(g, t + w / 2, h + d / 2 - 20, s);
          return (
            <g key={e.id}>
              <g transform={onWall(g)}>
                {R(g, s, t, t + w, h, h + d, { fill: col, stroke: WOODD, strokeWidth: 1.3 * P })}
                {R(g, s, t + 25, t + w - 25, h + 25, h + d - 60, { fill: wood ? WOODL : '#FFFFFF', opacity: wood ? 0.35 : 0.15 })}
                {wood && Array.from({ length: 8 }, (_, i) => { const k = i + 1, o = h + (d * k) / 9 + (k % 2 ? 8 : -5);
                  return <path key={k} d={`M${g.offA + t + 10} ${s * o}C${g.offA + t + w * 0.35} ${s * (o - 9)} ${g.offA + t + w * 0.65} ${s * (o + 11)} ${g.offA + t + w - 10} ${s * o}`} fill="none" stroke={WOODD} strokeWidth={0.7 * P} opacity={0.4} />; })}
                {app ? <>
                  {R(g, s, t + 30, t + w - 30, h + d - 55, h + d + 8, { fill: app === 'oven' ? '#232425' : '#8C9195', stroke: app === 'oven' ? '#000000' : '#5F656A', strokeWidth: P })}
                  {app === 'oven' && [0, 1, 2, 3].map(q => <g key={q}>{C(g, s, t + w * (0.3 + q * 0.13), h + d - 24, 9, { fill: '#6A6E72' })}</g>)}
                </> : L(g, s, t + w * 0.35, h + d + 14, t + w * 0.65, h + d + 14, { stroke: '#3D3A35', strokeWidth: 3 * P })}
              </g>
              <text x={c.x} y={c.y - 8 * P} {...TXT} fontSize={9.5 * P} fontWeight={700} letterSpacing="0.05em" fill="#3A2814">VISOKI</text>
              <text x={c.x} y={c.y + 3 * P} {...TXT} fontSize={9.5 * P} fontWeight={700} letterSpacing="0.05em" fill="#3A2814">{name}</text>
              {labels && <text x={c.x} y={c.y + 14 * P} {...TXT} fontFamily={MONO} fontSize={8.5 * P} fontWeight={600} fill="#5C4024">{e.label}{e.ownFront ? " ◆" : ""}</text>}
            </g>
          );
        }
        if (e.kind === 'corner-l') {
          // one L worktop over both arms; label in the corner square
          const c = lAtEnd(e) ? wallPoint(g, t + w - top / 2, h + top / 2, s) : wallPoint(g, t + top / 2, h + top / 2, s);
          return (
            <g key={e.id}>
              <path d={lPath(e, g, top)} fill={wt} stroke={TOPL} strokeWidth={P} />
              {labels && <text x={c.x} y={c.y} {...TXT} fontFamily={MONO} fontSize={9 * P} fontWeight={600} fill="#A39A8C">{e.label}{e.ownFront ? " ◆" : ""}</text>}
            </g>
          );
        }
        const lc = wallPoint(g, t + w / 2, h + top - 50, s), b1 = w * 0.06, bw = Math.min(w * 0.62, 560), one = (bw - 34) / 2;
        return (
          <g key={e.id}>
            <g transform={onWall(g)}>
              {R(g, s, t, t + w, h, h + top, { fill: wt, stroke: TOPL, strokeWidth: P })}
              {L(g, s, t, h + top - 8, t + w, h + top - 8, { stroke: '#E2DACB', strokeWidth: 2.2 * P })}
              {e.kind === 'sink' && <>
                {R(g, s, t + b1 - 20, t + w - 30, h + 100, h + 540, { fill: '#C3C7CA', stroke: '#80868B', strokeWidth: 1.2 * P })}
                {[b1, b1 + one + 34].map(x0 => <g key={x0}>
                  {R(g, s, t + x0, t + x0 + one, h + 130, h + 515, { fill: '#9DA3A8', stroke: '#6F757A', strokeWidth: 1.2 * P })}
                  {R(g, s, t + x0 + 16, t + x0 + one - 16, h + 146, h + 499, { fill: '#AEB4B8' })}
                  {C(g, s, t + x0 + one / 2, h + 330, 22, { fill: '#6F757A' })}
                </g>)}
                {w - 50 - (b1 + bw + 24) > 120 && Array.from({ length: 6 }, (_, r) =>
                  <g key={r}>{L(g, s, t + b1 + bw + 44, h + 175 + r * 58, t + w - 70, h + 175 + r * 58, { stroke: '#8E959A', strokeWidth: 1.1 * P })}</g>)}
                {C(g, s, t + b1 + one + 17, h + 75, 24, { fill: '#B8BEC2', stroke: '#5F656A', strokeWidth: P })}
                {L(g, s, t + b1 + one + 17, h + 75, t + b1 + one + 17, h + 235, { stroke: '#5F656A', strokeWidth: 3.2 * P })}
              </>}
              {(e.kind === 'oven' || e.hob) && <>
                {R(g, s, t + 30, t + w - 30, h + 50, h + 555, { fill: '#1C1D1F', stroke: '#000000', strokeWidth: P })}
                {[[0.3, 0.3, 105], [0.7, 0.3, 80], [0.3, 0.72, 80], [0.7, 0.72, 105]].map(([kx, ky, r]) => <g key={`${kx}${ky}`}>
                  {C(g, s, t + w * kx, h + 50 + 505 * ky, r, { fill: 'none', stroke: '#4E5257', strokeWidth: 1.3 * P })}
                  {C(g, s, t + w * kx, h + 50 + 505 * ky, r * 0.55, { fill: 'none', stroke: '#3A3D41', strokeWidth: P })}
                </g>)}
              </>}
            </g>
            {labels && <text x={lc.x} y={lc.y} {...TXT} transform={`rotate(${readable(deg(g))} ${lc.x} ${lc.y})`} fontFamily={MONO} fontSize={9 * P} fontWeight={600} fill="#A39A8C">{e.label}{e.ownFront ? " ◆" : ""}</text>}
          </g>
        );
      })}
    </g>
  );
}

/** Dimension chains outside the walls (units, or openings on walls without units, then the inner length) and clearances. */
export function KoteLayer({ project, dims, P, real, unit, upper = false }: { project: Project; dims: ReturnType<typeof planDimensions>; P: number; real: boolean; unit: Unit; upper?: boolean }) {
  const geoms = wallGeoms(project.room);
  const DIM = real ? '#2B2A28' : '#1C1B19', EXT = real ? '#9C9488' : '#A59D90';
  const kindOf = (id?: string) => {
    const e = project.elements.find(x => x.id === id);
    if (e) return NAME[e.kind];
    const o = project.room.openings.find(x => x.id === id);
    if (o) return o.kind === 'door' ? 'VRATA' : 'PROZOR';
    const b = project.room.obstacles?.find(x => x.id === id);
    return b && (b.kind === 'radiator' ? 'RADIJATOR' : b.kind === 'chimney' ? 'DIMNJAK' : b.kind === 'column' ? 'STUB' : (b.label ?? 'PREPREKA').toUpperCase());
  };
  const out: React.ReactNode[] = [];
  /** Filled arrowhead with its tip at (x, y), pointing along (dx, dy). */
  const head = (x: number, y: number, dx: number, dy: number, c: string, ah: number, k: string) =>
    <path key={k} d={`M${x - dx * ah - dy * ah * 0.4} ${y - dy * ah + dx * ah * 0.4}L${x} ${y}L${x - dx * ah + dy * ah * 0.4} ${y - dy * ah - dx * ah * 0.4}Z`} fill={c} stroke={c} strokeWidth={0.8 * P} />;

  for (const ch of dims.chains) {
    const g = geoms[ch.wallId], o = -interiorSide(geoms, ch.wallId) as 1 | -1, rot = readable(deg(g));
    const at = (t: number, off: number) => wallPoint(g, t, off, o);
    const last = ch.stops[ch.stops.length - 1], g1 = (real ? 46 : 34) * P, g2 = (real ? 92 : 64) * P;
    const rows: [number[], number, boolean][] = ch.stops.length > 2 ? [[ch.stops, g.th / 2 + g1, false], [[0, last], g.th / 2 + g2, true]] : [[[0, last], g.th / 2 + g1, true]];
    for (const [stops, off, total] of rows) {
      const k = `${ch.wallId}-${total}`, a = at(stops[0], off), b = at(stops[stops.length - 1], off);
      if (upper && !total && ch.of === 'units') { const tg = at(stops[0] - 20, off - 5 * P); out.push(<text key={`${k}-tag`} x={tg.x} y={tg.y} {...TXT} textAnchor="end" transform={`rotate(${rot} ${tg.x} ${tg.y})`} fontSize={8.5 * P} fontWeight={700} letterSpacing="0.08em" fill="#1D4632">GORNJI</text>); } // the chain measures the wall units
      out.push(<path key={k} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke={DIM} strokeWidth={(real ? 0.9 : 1) * P} />);
      stops.forEach((t, i) => {
        const e0 = at(t, g.th / 2 + 5 * P), e1 = at(t, off + 6 * P), p = at(t, off);
        out.push(<path key={`${k}-x${i}`} d={`M${e0.x} ${e0.y}L${e1.x} ${e1.y}`} stroke={EXT} strokeWidth={0.8 * P} />);
        if (!real) { const q = 7 * P; out.push(<path key={`${k}-t${i}`} d={`M${p.x - (g.ux + g.uy) * q} ${p.y - (g.uy - g.ux) * q}L${p.x + (g.ux + g.uy) * q} ${p.y + (g.uy - g.ux) * q}`} stroke={DIM} strokeWidth={1.4 * P} />); }
        else {
          if (i > 0) out.push(head(p.x, p.y, g.ux, g.uy, DIM, 8 * P, `${k}-a${i}`));
          if (i < stops.length - 1) out.push(head(p.x, p.y, -g.ux, -g.uy, DIM, 8 * P, `${k}-b${i}`));
        }
      });
      for (let i = 0; i + 1 < stops.length; i++) {
        const seg = stops[i + 1] - stops[i];
        const short = seg < 140, tm = (stops[i] + stops[i + 1]) / 2, c = at(tm, short ? off - 9 * P : off + 9 * P); // a short gap (e.g. 50 to the corner) still gets its number, under the line
        out.push(<text key={`${k}-v${i}`} x={c.x} y={c.y} {...TXT} transform={`rotate(${rot} ${c.x} ${c.y})`} fontFamily={real ? undefined : MONO}
          fontSize={(total ? 11.5 : short ? 9 : 10.5) * P} fontWeight={total ? 700 : 600} letterSpacing={total && real ? '0.03em' : undefined} fill={DIM}>
          {total && real ? `ZID ${ch.wallId} · ${lenText(seg, real, unit)}` : lenText(seg, real, unit)}</text>);
        const nm = !total && real && seg >= 260 ? kindOf(ch.items[i]) : undefined;
        if (nm) { const n = at(tm, off - 9 * P); out.push(<text key={`${k}-n${i}`} x={n.x} y={n.y} {...TXT} transform={`rotate(${rot} ${n.x} ${n.y})`} fontSize={8 * P} fontWeight={600} letterSpacing="0.06em" fill="#5F5A52">{nm}</text>); }
      }
    }
  }

  dims.clearances.forEach((c, i) => {
    const len = Math.hypot(c.to.x - c.from.x, c.to.y - c.from.y), dx = (c.to.x - c.from.x) / len, dy = (c.to.y - c.from.y) / len;
    const col = c.narrow ? '#C2410C' : DIM, txt = lenText(c.length, real, unit) + (c.narrow ? ' · uzak prolaz' : '');
    const m = { x: c.from.x + (c.to.x - c.from.x) * 0.3, y: c.from.y + (c.to.y - c.from.y) * 0.3 }, half = (txt.length * (real ? 3.6 : 3.8) + 8) * P;
    out.push(<path key={`c${i}`} d={`M${c.from.x} ${c.from.y}L${m.x - dx * half} ${m.y - dy * half}M${m.x + dx * half} ${m.y + dy * half}L${c.to.x} ${c.to.y}`} stroke={col} strokeWidth={1.1 * P} />);
    out.push(head(c.from.x, c.from.y, -dx, -dy, col, 9 * P, `c${i}a`), head(c.to.x, c.to.y, dx, dy, col, 9 * P, `c${i}b`));
    if (c.narrow) out.push(<rect key={`c${i}r`} x={m.x - half} y={m.y - 9 * P} width={2 * half} height={18 * P} fill="#FBE3D3" />);
    out.push(<text key={`c${i}t`} x={m.x} y={m.y} {...TXT} fontFamily={real ? undefined : MONO} fontSize={11 * P} fontWeight={600} fill={c.narrow ? '#7C2D0A' : DIM}>{txt}</text>);
  });
  return <g pointerEvents="none">{out}</g>;
}

/** Legend of the Realni plan (Prostor legend card, Nacrti Prezentacija · odozgo): swatch style, text, optional glyph. */
export const REAL_LEGEND: [React.CSSProperties, string, string?][] = [
  [{ background: '#5A5652' }, 'Zid (puna debljina)'],
  [{ background: '#EEE8DE', border: '1px solid #D3CABA' }, 'Pod'],
  [{ background: '#F5F1EA', border: '1.2px solid #D8CFC0' }, 'Radna ploča (donji elementi)'],
  [{ background: '#B8874F', border: '1.2px solid #8A6034' }, 'Visoki element (dekor fronte)'],
  [{ background: '#C3C7CA', border: '1.2px solid #80868B' }, 'Sudopera i ceđaljka'],
  [{ background: '#1C1D1F' }, 'Ploča za kuvanje'],
  [{ border: '1.2px dashed #7A5A3A' }, 'Gornji element (iznad radne ploče)'],
  [{ borderTop: '1.5px solid #8A6034', height: 0, transform: 'rotate(-35deg)' }, 'Vrata i luk otvaranja'],
  [{ background: '#FFFFFF', border: '1.5px solid #5A5652', borderLeft: 0, borderRight: 0 }, 'Prozor u zidu'],
  [{ background: '#FFFFFF', border: '1px solid #1C1B19' }, 'Prolaz (Kote) · narandžasto ispod 1000', '↔'],
  [{ background: '#1E50C8', color: '#FFFFFF', borderRadius: '50%', width: 20, height: 20 }, 'Voda · O odvod · S struja · G gas', 'V'],
];
