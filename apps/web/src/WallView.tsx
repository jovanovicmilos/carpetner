// Wall elevation, laid out as design/Zid.dc.html: wall tabs, elevation seen from the room (units with front divisions and
// handles, worktop, plinth, window, installations, width chain and height chain), installations table, checks, heights.
import {
  armB, blindSpan, installationHost, lAtEnd, lCorner, interiorSide, layoutIssues, nextId, outletIssues, PRESETS, roomWalls, sideOf, wallGeoms, wallHeightAt,
  type Element, type Installation, type Project,
} from 'engine';
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { frontLayout } from './fronts';
import { Header } from './Header';
import { PlannerHeader } from './Planner';
import { Tip } from './help';
import { fmt, INSTALLATION_MARK, INSTALLATION_NAME, OBSTACLE_NAME, parseLength } from './labels';
import { ID_PREFIX, LIBRARY } from './library';
import { markProject, useProject } from './store';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { AlertTriangle, Check, Plus, X as Close } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { APP_FIXED, IconBtn, RAIL, RAIL_SEP, RAIL_TOG, RailIcon, STEP_DONE } from './ui';
import { RI } from './railIcons';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const INST_ITEMS = LIBRARY.flatMap(i => (i.type === 'inst' ? [i] : []));

const UNDER_WORKTOP = new Set(['base', 'sink', 'drawer', 'oven', 'corner-blind', 'corner-l', 'appliance-front', 'filler']);
const SUFFIX: Partial<Record<Element['kind'], string>> = { sink: 'sudopera', 'appliance-front': 'MSP', oven: 'rerna', tall: 'frižider' };
const FILL: Partial<Record<Element['kind'], string>> = { filler: '#E0CCAD', oven: '#3A3936', tall: '#D6BE98' };
const RING: Record<Installation['kind'], string> = { water: '#1E50C8', drain: '#57534E', power: '#1C1B19', power400: '#1C1B19', gas: '#B4440E' };
const INK = '#1C1B19', MUTED = '#5F5A52';

/** `customer`: opened from the customer planner (/kupac/zid) — the customer's stepper, back to Raspored. */
export function WallView({ customer }: { customer?: boolean }) {
  const base = customer ? '/kupac/zid' : '/zid';
  const { id } = useParams();
  const navigate = useNavigate();
  const project = useProject(s => s.project);
  const change = useProject(s => s.change);
  const [showFronts, setShowFronts] = useState(true);
  const [instOnTop, setInstOnTop] = useState(true);
  // installation picked on the drawing ↔ its row in the table on the right (user 2026-11-26)
  const [selInst, setSelInst] = useState<string | null>(null);
  const pick = (id: string) => setSelInst(s => (s === id ? null : id));
  useEffect(() => { if (selInst) document.getElementById(`inst-row-${selInst}`)?.scrollIntoView({ block: 'nearest' }); }, [selInst]);
  if (!project) return <Navigate to="/brzi-start" replace />;
  const walls = roomWalls(project.room);
  const geoms = wallGeoms(project.room);
  const wall = walls.find(w => w.id === id);
  if (!wall) return walls.length ? <Navigate to={`${base}/${walls[0].id}`} replace /> : <Navigate to={customer ? '/kupac/prostor' : '/projekat'} replace />;

  const unit = project.unit;
  const f = (mm: number) => fmt(mm, unit);
  const g = geoms[wall.id], inner = g.inner, side = interiorSide(geoms, wall.id);
  const edit = (id: string, patch: Partial<Installation>) =>
    change(p => ({ ...p, room: { ...p.room, installations: p.room.installations.map(x => (x.id === id ? { ...x, ...patch } : x)) } }));
  // Sloped wall (attic): the ceiling line runs from heightStart to heightEnd; the drawing scales to the higher end.
  const h0 = wallHeightAt(project.room, g, 0), h1 = wallHeightAt(project.room, g, inner), H = Math.max(h0, h1);
  const dims = PRESETS[project.presetId === 'none' ? 'workshop' : project.presetId];
  const here = <T extends { wallId?: string; side?: 1 | -1 }>(x: T) => x.wallId === wall.id && sideOf(geoms, x) === side;

  // Ugaoni L standing on another wall with its arm B here (design UgaoniL „Pogled na zid B“): drawn as the same unit seen from
  // this wall — arm B as its width, arm A in section, the arms' doors swapped.
  const lHere = project.elements.flatMap(e => {
    const c = e.kind === 'corner-l' ? lCorner(project.room, e) : null;
    return c && c.wallId === wall.id ? [{ ...e, wallId: wall.id, side: undefined, offset: c.from, width: armB(e), armB: e.width, sideDoor: (e.sideDoor ?? 'A') === 'A' ? 'B' as const : undefined }] : [];
  });
  const els = [...project.elements.filter(here), ...lHere.filter(here)];
  const lows = els.filter(e => UNDER_WORKTOP.has(e.kind));
  const talls = els.filter(e => e.kind === 'tall');
  const uppers = els.filter(e => e.kind === 'wall');
  const openings = project.room.openings.filter(here);
  const obstacles = (project.room.obstacles ?? []).filter(o => o.wallId && here(o));
  const insts = project.room.installations.filter(here);
  const ids = new Set<string>([...els, ...openings, ...obstacles, ...insts].map(x => x.id));
  const issues = [...layoutIssues(project), ...outletIssues(project)].filter(i => i.ids.some(x => ids.has(x)));
  // Positive check shown with a green tick (design): pipes that are behind the sink unit.
  const okPipes = insts.filter(i => (i.kind === 'water' || i.kind === 'drain') && installationHost(project, i)?.kind === 'sink');
  const sinkLabel = okPipes.length ? installationHost(project, okPipes[0])!.label : '';

  const plinth = lows.find(e => e.legs)?.legs ?? dims.plinthHeight;
  const carcassTop = lows.length ? Math.max(...lows.map(e => (e.legs ?? 0) + e.height)) : null;
  const worktopTop = carcassTop !== null ? carcassTop + dims.worktopThickness : null;
  const upperFrom = uppers.length ? Math.min(...uppers.map(e => e.elevation ?? 0)) : null;
  const upperTop = uppers.length ? Math.max(...uppers.map(e => (e.elevation ?? 0) + e.height)) : null;
  const chain = [...lows, ...talls];

  // Design scale: 640 px for the wall, 520 px for the room height.
  const k = Math.min(640 / inner, 520 / H);
  const x0 = 120, y0 = 60, Wp = inner * k, floorY = y0 + H * k;
  const X = (offset: number, width = 0) => x0 + (side > 0 ? offset : inner - offset - width) * k;
  const Y = (z: number) => floorY - z * k;
  const vbW = x0 + Wp + 100, vbH = floorY + 60;

  const unitSvg = (e: Element) => {
    const z0 = e.kind === 'wall' ? e.elevation ?? 0 : e.legs ?? plinth; // dishwasher front / filler stand on the run's plinth (like 3D, Nacrti)
    const x = X(e.offset, e.width), w = e.width * k, top = Y(z0 + e.height), h = e.height * k;
    const { fronts } = frontLayout(e, project.rules);
    // blind part on the corner side (engine blindSpan: left or right); its mask is one of the fronts
    const span = blindSpan(e), blind = span ? (span[1] - span[0]) * k : 0, bx = x + (span?.[0] ?? 0) * k;
    const label = e.kind === 'wall' ? `${e.label} ${f(e.width)}` : `${e.label}${SUFFIX[e.kind] ? ` ${SUFFIX[e.kind]}` : ''}`;
    const up = e.kind === 'wall';
    // Handle on the opening side: doors vertical near the top (base, tall) or horizontal at the bottom (wall units); drawers centred.
    const handles = showFronts && e.kind !== 'filler' ? fronts.map((fr, i) => { // a filler has no handle (KONSTRUKCIJA)
      if (fr.noHandle) return null; // Ugaoni L side door: opened by the bi-fold door's handle
      const fx = x + fr.x * k, fy = top + fr.y * k, fw = fr.w * k, fh = fr.h * k;
      if (!fr.hinge || fr.hinge === 'T') { const hy = fr.hinge === 'T' ? fy + fh - 8 : fy + 8; return <line key={i} x1={fx + fw / 2 - 10} y1={hy} x2={fx + fw / 2 + 10} y2={hy} stroke={INK} strokeWidth={2} />; } // kip: at the bottom
      const openRight = fr.hinge === 'L';
      const hx = openRight ? fx + fw - 8 : fx + 8;
      return up
        ? <line key={i} x1={openRight ? hx - 24 : hx} y1={fy + fh - 10} x2={openRight ? hx : hx + 24} y2={fy + fh - 10} stroke={INK} strokeWidth={2} />
        : <line key={i} x1={hx} y1={fy + 12} x2={hx} y2={fy + 36} stroke={INK} strokeWidth={2} />;
    }) : null;
    return (
      <g key={e.id}>
        <rect x={x} y={top} width={w} height={h} fill={FILL[e.kind] ?? '#EADBC4'} stroke={INK} strokeWidth={1.2} />
        {blind > 0 && <>
          <rect x={bx} y={top} width={blind} height={h} fill="#EFEBE3" stroke={INK} strokeWidth={1.2} strokeDasharray="4 3" />
          <text x={bx + blind / 2} y={top + h / 2 + 4} textAnchor="middle" fontSize={10} fill={MUTED}>slepo</text>
        </>}
        {showFronts && fronts.slice(1).map((fr, i) => (fr.y === fronts[i].y
          ? <line key={i} x1={x + fr.x * k} y1={top} x2={x + fr.x * k} y2={top + h} stroke={INK} strokeWidth={1.2} />
          : <line key={i} x1={x} y1={top + fr.y * k} x2={x + w} y2={top + fr.y * k} stroke={INK} strokeWidth={1.2} />))}
        {handles}
        {e.kind === 'corner-l' && (() => {
          // the other arm in section at the corner (its depth), its door's edge as a thick line where the two doors meet
          const at = (a: number) => (side > 0 ? x + a * k : x + (e.width - a) * k), [a0, a1] = lAtEnd(e) ? [e.width - e.depth, e.width] : [0, e.depth];
          const sx = Math.min(at(a0), at(a1)), sw = e.depth * k, edge = at(lAtEnd(e) ? e.width - e.depth : e.depth);
          return <g>
            <rect x={sx} y={top} width={sw} height={h} fill="url(#wv-hatch)" stroke={INK} strokeWidth={1.2} />
            <text x={sx + sw / 2} y={top + h / 2 - 4} textAnchor="middle" fontSize={10} fill={MUTED}>krak {here(project.elements.find(o => o.id === e.id)!) ? 'B' : 'A'}</text>
            <text x={sx + sw / 2} y={top + h / 2 + 9} textAnchor="middle" fontSize={10} fill={MUTED}>u preseku</text>
            {showFronts && <line x1={edge} y1={top} x2={edge} y2={top + h} stroke={INK} strokeWidth={3} />}
          </g>;
        })()}
        <text x={e.kind === 'corner-l' ? ((side > 0) === !lAtEnd(e) ? x + (w + e.depth * k) / 2 : x + (w - e.depth * k) / 2) : span?.[0] === 0 ? x + (blind + w) / 2 : x + (w - blind) / 2} y={top + h / 2 + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill={e.kind === 'oven' ? '#FFFFFF' : INK}>{label}</text>{/* label over the open part */}
      </g>
    );
  };

  const instSvg = insts.map(i => {
    const [letter, bg, fg] = INSTALLATION_MARK[i.kind];
    const cx = X(i.offset), cy = Y(i.height);
    const behind = !!installationHost(project, i);
    const on = selInst === i.id;
    return (
      <g key={i.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${INSTALLATION_NAME[i.kind]} ${i.id}, h ${f(i.height)}`} className="cursor-pointer outline-none"
        onClick={e => { e.stopPropagation(); pick(i.id); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i.id); } }}>
        {on && <circle cx={cx} cy={cy} r={17} fill="rgba(46,107,78,0.15)" stroke="#2E6B4E" strokeWidth={2.5} />}
        {behind && <circle cx={cx} cy={cy} r={13} fill="none" stroke={RING[i.kind]} strokeWidth={1.5} strokeDasharray="3 2" />}
        <circle cx={cx} cy={cy} r={9} fill={bg} stroke={i.kind === 'power' || i.kind === 'power400' ? INK : undefined} />
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize={10} fontWeight={700} fill={fg}>{letter}</text>
        {!behind && <>
          {worktopTop !== null && i.height > worktopTop && <line x1={cx} y1={cy + 12} x2={cx} y2={Y(worktopTop) - 2} stroke={INK} strokeWidth={0.8} strokeDasharray="2 2" />}
          <text x={cx + 12} y={cy + 4} fontSize={11} fill={INK}>h {f(i.height)}</text>
        </>}
      </g>
    );
  });

  // Height chain on the right: plinth, carcass, worktop, gap, upper unit, to the ceiling.
  const levels = [...new Set([0, plinth, carcassTop, worktopTop, upperFrom, upperTop, H].filter((v): v is number => v !== null && v >= 0 && v <= H))].sort((a, b) => a - b);
  const dx = x0 + Wp + 30;
  const ticks = [x0, ...chain.flatMap(e => [X(e.offset, e.width), X(e.offset, e.width) + e.width * k]), x0 + Wp];

  // a new installation on this wall, in the middle, at its usual height (rail buttons and the Dodaj menu)
  const addInst = (it: (typeof INST_ITEMS)[number]) => change(p => ({ ...p, room: { ...p.room, installations: [...p.room.installations,
    { id: nextId(p.room.installations.map(o => o.id), ID_PREFIX[it.kind]), kind: it.kind, wallId: wall.id, side, offset: Math.round(inner / 2), height: it.height }] } }));

  return (
    <div className={APP_FIXED}>
      {customer ? <PlannerHeader project={project} role="kupac" step={1} /> : <Header units />}
      <div className="flex min-h-0 flex-1 max-[900px]:flex-col">
        {/* tool rail (design Zid, EDITOR_LAYOUT.md): back to the plan · Fronte, Instalacije kroz korpus · add water / power / gas */}
        <nav aria-label="Alati pogleda na zid" className={RAIL}>
          <IconBtn side="right" tip="Nazad na plan (Prostor)" aria-label="Nazad na plan" className="size-10 rounded-lg" to={customer ? '/kupac/prostor' : '/projekat'}><RailIcon d={RI.nazad} /></IconBtn>
          <span className={RAIL_SEP} />
          <IconBtn side="right" aria-pressed={showFronts} tip={`Fronte: ${showFronts ? 'sakrij' : 'prikaži'}`} aria-label="Fronte" className={RAIL_TOG} onClick={() => setShowFronts(!showFronts)}><RailIcon d={RI.fronte} /></IconBtn>
          <IconBtn side="right" aria-pressed={instOnTop} tip="Instalacije kroz korpus (providno)" aria-label="Instalacije kroz korpus" className={RAIL_TOG} onClick={() => setInstOnTop(!instOnTop)}><RailIcon d={RI.instalacije} /></IconBtn>
          <span className={RAIL_SEP} />
          {([['water', 'Dodaj vodu', 'voda (V)', RI.voda], ['power', 'Dodaj struju', 'struja (S)', RI.struja],
            ['gas', 'Dodaj gas', 'gas (G)', RI.gas]] as const).map(([kind, t, tip, d]) => {
            const it = INST_ITEMS.find(x => x.kind === kind);
            return it && <IconBtn key={kind} side="right" tip={`Dodaj instalaciju: ${tip}`} aria-label={t} className="size-10 rounded-lg" onClick={() => addInst(it)}><RailIcon d={d} /></IconBtn>;
          })}
        </nav>
        <main className="flex min-h-0 min-w-0 flex-[1_1_auto] flex-col overflow-auto">
          <div className="flex flex-wrap items-center gap-3 border-0 border-b border-solid border-border px-5 py-3">
            <h1 className="m-0 flex items-center text-[18px] font-semibold">Pogled na zid<Tip k="wall.view" align="right" /></h1>
            <Tabs value={wall.id} onValueChange={id => navigate(`${base}/${id}`)}><TabsList aria-label="Zid">
              {/* design: tabs only for walls with units, by name; the opened wall always has a tab */}
              {walls.filter(w => w.id === wall.id || project.elements.some(e => e.wallId === w.id)).sort((x, y) => x.id.localeCompare(y.id)).map(w => (
                <TabsTrigger key={w.id} value={w.id}>{w.island ? 'Ostrvo' : `Zid ${w.id}`} · {f(geoms[w.id].inner)}</TabsTrigger>
              ))}
            </TabsList></Tabs>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-5">
            <svg viewBox={`0 0 ${vbW} ${vbH}`} role="img" className="size-full max-w-[900px] font-mono" onClick={() => setSelInst(null)}
              aria-label={`Zid ${wall.id}, ${inner} × ${H} mm, ${els.length} elemenata, ${insts.length} instalacija`}>
              <defs>
                <pattern id="wv-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <path d="M0 0V6" stroke="#A8A29E" strokeWidth={2} />
                </pattern>
              </defs>
              <polygon points={`${X(0)},${floorY} ${X(0)},${Y(h0)} ${X(inner)},${Y(h1)} ${X(inner)},${floorY}`} fill="#FAF8F4" stroke={INK} strokeWidth={1.5} />
              <line x1={x0 - 40} y1={floorY} x2={x0 + Wp + 40} y2={floorY} stroke={INK} strokeWidth={2} />
              <text x={x0 - 36} y={floorY - 6} fontSize={11} fill={MUTED}>pod</text>
              <text x={x0 - 36} y={Y(side > 0 ? h0 : h1) - 4} fontSize={11} fill={MUTED}>{h0 === h1 ? 'plafon' : `kosina ${f(side > 0 ? h0 : h1)} → ${f(side > 0 ? h1 : h0)}`}</text>
              {openings.map(o => {
                const x = X(o.offset, o.width), w = o.width * k, top = Y(o.sill + o.height);
                return (
                  <g key={o.id}>
                    <rect x={x} y={top} width={w} height={o.height * k} fill={o.kind === 'window' ? '#E3EBF7' : '#FFFFFF'} stroke={INK} strokeWidth={1.2} />
                    {o.kind === 'window' && o.width >= 800 && <line x1={x + w / 2} y1={top} x2={x + w / 2} y2={top + o.height * k} stroke={INK} strokeWidth={1} />}
                    <text x={x + w / 2} y={top - 8} textAnchor="middle" fontSize={11} fill={MUTED}>
                      {o.kind === 'window' ? `prozor ${f(o.width)} × ${f(o.height)}, parapet ${f(o.sill)}` : `vrata ${f(o.width)} × ${f(o.height)}`}
                    </text>
                  </g>
                );
              })}
              {obstacles.map(o => {
                const z0 = o.elevation ?? 0, z1 = o.height ? z0 + o.height : H;
                return <g key={o.id}><rect x={X(o.offset ?? 0, o.width)} y={Y(z1)} width={o.width * k} height={(z1 - z0) * k} fill="url(#wv-hatch)" stroke={INK} strokeWidth={1.2} /><title>{OBSTACLE_NAME[o.kind]}</title></g>;
              })}
              {!instOnTop && instSvg}
              {worktopTop !== null && lows.map(e => (
                <rect key={`wt-${e.id}`} x={X(e.offset, e.width)} y={Y(worktopTop)} width={e.width * k} height={dims.worktopThickness * k} fill="#8A7A63" stroke={INK} strokeWidth={1} />
              ))}
              {chain.filter(e => (e.legs ?? plinth) > 0).map(e => (
                <rect key={`pl-${e.id}`} x={X(e.offset, e.width)} y={Y(e.legs ?? plinth)} width={e.width * k} height={(e.legs ?? plinth) * k} fill="#D6BE98" stroke={INK} strokeWidth={1} />
              ))}
              {els.map(unitSvg)}
              {instOnTop && instSvg}

              <line x1={dx} y1={y0} x2={dx} y2={floorY} stroke={INK} strokeWidth={1} />
              {levels.map(v => <line key={`t${v}`} x1={dx - 6} y1={Y(v)} x2={dx + 6} y2={Y(v)} stroke={INK} />)}
              {levels.slice(1).map((v, i) => <text key={`h${v}`} x={dx + 10} y={(Y(v) + Y(levels[i])) / 2 + 4} fontSize={11}>{f(v - levels[i])}</text>)}

              {chain.length > 0 && <>
                <line x1={x0} y1={floorY + 32} x2={x0 + Wp} y2={floorY + 32} stroke={INK} strokeWidth={1} />
                {ticks.map((x, i) => <line key={`b${i}`} x1={x} y1={floorY + 26} x2={x} y2={floorY + 38} stroke={INK} />)}
                {chain.map(e => <text key={`w${e.id}`} x={X(e.offset, e.width) + (e.width * k) / 2} y={floorY + 50} textAnchor="middle" fontSize={11}>{f(e.width)}</text>)}
              </>}
              {h0 !== h1 && <line x1={X(0)} y1={Y(h0)} x2={X(inner)} y2={Y(h1)} stroke={INK} strokeWidth={2} strokeDasharray="8 4"><title>Kosina</title></line>}
            </svg>
          </div>
        </main>

        <aside className="box-border max-[900px]:max-h-[42vh] max-[900px]:flex-[0_0_auto] max-[900px]:border-l-0 max-[900px]:border-t flex min-h-0 flex-[0_0_400px] flex-col gap-4 overflow-y-auto border-0 border-l border-solid border-border bg-white p-5" aria-label="Instalacije na zidu">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="m-0 flex items-center text-[18px]">Instalacije<Tip k="wall.installations" align="left" /></h2>
            {/* Installations are edited here too (user 2026-11-20: Nacrti → "Uredi instalacije ovog zida" must edit): add on this wall, mm in the table, ×. */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="dark"><Plus aria-hidden="true" />Dodaj</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {INST_ITEMS.map(it => <DropdownMenuItem key={it.key} onSelect={() => addInst(it)}>
                  <span className="size-2.5 flex-none rounded-full" style={{ background: INSTALLATION_MARK[it.kind][1] }} />{it.name} na zid {wall.id}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="rounded-lg border border-solid border-border">
            <Table className="font-mono">
              <TableHeader><TableRow><TableHead className="font-sans">Tip</TableHead><TableHead className="font-sans">Zid</TableHead><TableHead className="text-right font-sans">Od ugla</TableHead><TableHead className="text-right font-sans">Visina</TableHead><TableHead className="font-sans">Element</TableHead></TableRow></TableHeader>
              <TableBody>
                {project.room.installations.map(i => (
                  <TableRow key={i.id} id={`inst-row-${i.id}`} aria-selected={selInst === i.id} onClick={e => { if (!(e.target as HTMLElement).closest('input,button')) pick(i.id); }}
                    className={cn('cursor-pointer', selInst === i.id && '[&>td]:bg-ok-soft [&>td]:font-semibold')}>
                    <TableCell className="font-sans whitespace-normal"><span className="mr-1.5 box-border inline-block size-2.5 rounded-full" style={{ background: INSTALLATION_MARK[i.kind][1], border: i.kind === 'power' || i.kind === 'power400' ? `1px solid ${INK}` : undefined }} />{INSTALLATION_NAME[i.kind]}{i.diameter ? ` Ø${i.diameter}` : ''}</TableCell>
                    <TableCell>{i.wallId}</TableCell>
                    <TableCell className="text-right"><Cell label={`${INSTALLATION_NAME[i.kind]} ${i.id} od početka zida`} value={i.offset} unit={unit} onCommit={v => edit(i.id, { offset: v })} /></TableCell>
                    <TableCell className="text-right"><Cell label={`${INSTALLATION_NAME[i.kind]} ${i.id} visina od poda`} value={i.height} unit={unit} onCommit={v => edit(i.id, { height: v })} /></TableCell>
                    <TableCell className="py-1 pr-1"><span className="flex items-center justify-between gap-1">{hostLabel(project, i)}
                      <Tooltip><TooltipTrigger asChild>
                        <Button variant="ghost" size="icon-xs" aria-label={`Obriši ${INSTALLATION_NAME[i.kind]} ${i.id}`} className="text-muted-foreground"
                          onClick={() => change(p => ({ ...p, room: { ...p.room, installations: p.room.installations.filter(x => x.id !== i.id) } }))}><Close /></Button>
                      </TooltipTrigger><TooltipContent>Obriši</TooltipContent></Tooltip></span></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {/* No control in the design for TOK_PROJEKTA "nema instalacija"; only shown while the room has none. */}
            {!project.room.installations.length && (
              <Label className={cn('m-2 cursor-pointer px-1 py-2 font-normal', project.marks?.noInstallations && cn(STEP_DONE, 'rounded-md border border-solid px-2'))}>
                <Checkbox checked={!!project.marks?.noInstallations} onCheckedChange={v => markProject({ noInstallations: v === true })} />
                U prostoriji nema instalacija
              </Label>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="m-0 flex items-center text-[15px]">Provera rasporeda<Tip k="editor.checks" align="right" /></h3>
            {okPipes.length > 0 && <Ok>Voda i odvod su iza elementa za sudoperu ({sinkLabel}).</Ok>}
            {issues.map((i, n) => <Warn key={n}>{i.text}</Warn>)}
            {!issues.length && !okPipes.length && <Ok>Sve je u redu.</Ok>}
          </div>
          <div className="grid grid-cols-2 gap-2.5 border-0 border-t border-solid border-border pt-3.5 text-[13px] text-muted-foreground">
            {upperFrom !== null && <div><div>Gornji elementi od poda</div><div className={V}>{f(upperFrom)} {unit}</div></div>}
            {worktopTop !== null && <div><div>Radna ploča gore</div><div className={V}>{f(worktopTop)} {unit}</div></div>}
            {upperFrom !== null && worktopTop !== null && <div><div>Razmak radna — gornji</div><div className={V}>{f(upperFrom - worktopTop)} {unit}</div></div>}
            {lows.length > 0 && <div><div>Sokla</div><div className={V}>{f(plinth)} {unit}</div></div>}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Table cell length: reads as text, edits in place (mm/cm at the UI edge); Enter or leaving the cell saves. */
function Cell({ label, value, unit, onCommit }: { label: string; value: number; unit: Project['unit']; onCommit: (mm: number) => void }) {
  const shown = fmt(value, unit);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => { const v = parseLength(text, unit); if (v !== null && v >= 0 && v !== value) onCommit(v); else setText(shown); };
  return <Input type="text" inputMode="decimal" aria-label={label} value={text} onChange={e => setText(e.target.value)} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setText(shown); e.currentTarget.blur(); } }}
    className="-my-1 ml-auto h-7 w-[52px] border-transparent px-1 text-right font-mono shadow-none hover:border-input focus-visible:bg-white" />;
}

const V = 'font-mono text-[15px] text-foreground';

const Ok = ({ children }: { children: ReactNode }) => (
  <Alert className="border-0 p-0 [&>svg]:text-ok"><Check aria-hidden="true" /><AlertDescription className="text-foreground">{children}</AlertDescription></Alert>
);
const Warn = ({ children }: { children: ReactNode }) => (
  <Alert className="border-warn-line bg-warn-soft text-warn-ink"><AlertTriangle aria-hidden="true" /><AlertDescription className="text-warn-ink">{children}</AlertDescription></Alert>
);

function hostLabel(p: Project, i: Installation) {
  const host = installationHost(p, i);
  if (host) return host.label;
  const below = p.elements.find(e => e.wallId === i.wallId && UNDER_WORKTOP.has(e.kind) && i.offset >= e.offset && i.offset <= e.offset + e.width);
  return below ? 'radna' : '—';
}
