// Element page, laid out as design/Element.dc.html: element chips, carcass drawing (front without fronts + section),
// construction rules, the element's cut list, hardware, dark summary; printable part labels.
import {
  isHung,
  armB, isL, asRows, backCutout, lCorner, lDoors, minArm, blindFor, hasHingedDoors, DEFAULT_DRAWER_DEPTH_RESERVE, openingOf, DEFAULT_SLIDE, drawerSet, edgeCode, edgeTotals, format, SLIDES, frontRows, generateParts, hardware, heightToCeiling, makeElement, PRESETS, sheetEstimate,
  type ConstructionRules, type Element, type ElementKind, type Part, type Project, type Unit,
} from 'engine';
import { lazy, Suspense, useRef, useState } from 'react';
import { LFrontDrawing } from './LFront';
import { Link, Navigate, useParams } from 'react-router';
import { FIELD, FrontDecorField, LenField, NameField } from './fields';
import { Header } from './Header';
import { Tip } from './help';
import { fmt, kindName, LAYER_NAME, num, ownName } from './labels';
import { useProject } from './store';
import { workshopMaterials } from './prices';
import { useCatalogMaterials, useEffectivePrices } from './catalogData';
import { APP_FIXED, Choice, IconBtn, RAIL, RailIcon, SegmentedControl, STEP_DONE, STEP_TODO } from './ui';
import { RI } from './railIcons';
import { Locked } from './locks';
import { useTemplates } from './templates';
import { Button, buttonVariants } from '@/components/ui/button';
import { Splitter, useStoredSize } from './Splitter';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { CircleCheck, DoorClosed, DoorOpen, Expand, Plus, Printer, Shrink, X } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { realPalette } from './look';
import { Textarea } from '@/components/ui/textarea';

const SceneGL = lazy(() => import('./SceneGL').then(m => ({ default: m.SceneGL })));
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const decimal = (n: number, d = 2) => n.toLocaleString('sr-Latn', { maximumFractionDigits: d });
const TITLE: Record<Element['kind'], string> = {
  sink: 'Element za sudoperu', base: 'Donji element', drawer: 'Fiokar', oven: 'Element za rernu', 'corner-blind': 'Ugaoni element', 'corner-l': 'Ugaoni L (Г)',
  'appliance-front': 'Fronta MSP', filler: 'Filer', tall: 'Visoki element', wall: 'Gornji element',
};
// the card's icon actions share the outline of the Potvrdi button (user 2026-12-02)
const OUTLINED = 'border bg-white shadow-xs hover:bg-accent hover:text-accent-foreground'; // = shadcn outline
const GROUPS: [string, string[]][] = [['Donji', ['donji']], ['Visoki', ['visoki']], ['Gornji', ['gornji']]];
const PIPES = new Set(['water', 'drain', 'gas']);

// Layout classes; controls are stock shadcn (docs/SHADCN_EVERYWHERE.md). Sections use the Card look.
const COL = 'box-border flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto px-6 py-5 *:flex-none print:h-auto print:overflow-visible';
const CARD = 'flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm';
const CARD_H = 'm-0 flex items-center text-base leading-none font-semibold';

/** A card of the right column that folds (shadcn Accordion item; user 2026-11-26: all open by default, each can be collapsed). */
function Fold({ id, label, title, tip, dark, children }: { id: string; label: string; title: string; tip?: React.ReactNode; dark?: boolean; children: React.ReactNode }) {
  return (
    <AccordionItem value={id} asChild className="border-b-0">
      <section aria-label={label} className={dark ? 'flex flex-col rounded-xl bg-dark p-6 text-background shadow-sm' : cn(CARD, 'gap-0')}>
        <div className="flex items-center gap-1 [&>h3]:flex-1">
          <AccordionTrigger className={cn('items-center py-0 text-base leading-none font-semibold hover:no-underline', dark && '[&>svg]:text-background')}>
            <span>{title}</span>
          </AccordionTrigger>
          {tip}
        </div>
        <AccordionContent className="flex flex-col gap-4 pt-4 pb-0 text-base">{children}</AccordionContent>
      </section>
    </AccordionItem>
  );
}
const CHECK = 'cursor-pointer font-normal';
const MONO = 'font-mono';
const NUM = 'font-mono text-right';
const SUM_L = 'text-[12px] text-[#C9C3B8]';
const SUM_V = 'font-mono text-[20px]';
const GROUP = 'flex flex-col gap-2 text-sm font-medium';

export function ElementPage() {
  const { id } = useParams();
  const { project, change } = useProject();
  const prices = useEffectivePrices(), katMats = useCatalogMaterials();
  const addTemplate = useTemplates(s => s.add);
  const [tpl, setTpl] = useState<{ name: string; dims: boolean; mats: boolean; rules: boolean } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [view, setView] = useState<'draw' | '3d'>('draw');
  const [apart, setApart] = useState(false); // 3D tab: assembled, Rasklopi animates it apart
  const [opened, setOpened] = useState(false); // 3D tab: Otvori swings the doors, pulls the drawers
  // drawing / right column split in % of the width, remembered in this browser (per-viewer convenience)
  const splitRef = useRef<HTMLDivElement>(null);
  const [split, setSplit, splitRange] = useStoredSize('kroj.elementSplit', 55, 30, 75);
  const [selPart, setSelPart] = useState<string | null>(null); // board picked in the exploded 3D ↔ cut-list line (user 2026-11-25)
  if (!project) return <Navigate to="/brzi-start" replace />;
  const el = project.elements.find(e => e.id === id);
  if (!el) return <Navigate to="/projekat" replace />;

  const unit = project.unit;
  const f = (mm: number) => format(mm, unit);
  const single: Project = { ...project, elements: [el] };
  // a run-length sokla belongs to no single unit (user 2026-11-25): only the unit's own lines (a per-unit sokla carries its id)
  const parts = generateParts(single, true, true).filter(x => x.elementId === el.id); // + lines deleted by hand
  const hw = hardware(single);
  const areas = sheetEstimate(parts, project.materials, project.rules);
  const edges = edgeTotals(parts, project.rules, project.materials);
  const matName = (m: string) => project.materials[m]?.name ?? m;
  const r = project.rules;
  const drawer = drawerSet(project, el);

  const patch = (p: Partial<Element>) => change(pr => ({ ...pr, elements: pr.elements.map(e => (e.id === el.id ? { ...e, ...p } : e)) }));
  const setRules = (p: Partial<ConstructionRules>) => change(pr => ({ ...pr, rules: { ...pr.rules, ...p } }));
  const setKind = (kind: ElementKind) => change(pr => ({ ...pr, elements: pr.elements.map(e => (e.id !== el.id ? e
    : { ...makeElement(kind, e.wallId, e.offset, e.width, e.id, PRESETS[pr.presetId === 'none' ? 'workshop' : pr.presetId], e.materials), label: e.label, ...(e.side && { side: e.side }), ...(e.name && { name: e.name }), ...(e.note && { note: e.note }) })) }));
  const pieces = parts.flatMap(p => Array.from({ length: p.qty }, (_, i) => ({ ...p, n: i + 1 })));
  // Pipes behind the carcass: vertical band of the back cutout in the section.
  const bottom = isHung(el) ? el.elevation ?? 0 : el.legs ?? 0;
  const pipes = project.room.installations.filter(i => PIPES.has(i.kind) && i.wallId === el.wallId
    && i.offset >= el.offset && i.offset <= el.offset + el.width && i.height >= bottom && i.height <= bottom + el.height);
  const bc = backCutout(project, el);
  const cutout = bc ? { label: `${bc.w}×${bc.h}`, mid: bc.cy, h: bc.h } : null;
  const rank = (m: string) => (m === el.materials.carcass ? 0 : m === el.materials.front ? 1 : 2);
  const edgeLabel = edges.map(e => `${decimal(e.edge.thickness)} (${e.edge.material.split(' ')[0]})`).join(' / ');
  const edgeMeters = edges.map(e => decimal(e.meters, 1)).join(' / ');

  return (
    <div className={APP_FIXED}>
      <Header units />
      <div className="flex min-h-0 flex-1 print:h-auto print:overflow-visible">
      {/* units in a left rail like the tool rails (design Element / ElementMnogo, 2026-12-02): grouped by layer, the list
          scrolls with a fade at the bottom; the actions sit next to Crtež / 3D (user 2026-12-02) */}
      <nav aria-label="Elementi projekta" className={cn(RAIL, 'pt-2')}>
        <div role="list" aria-label="Elementi" className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto pt-0.5 pb-2 [scrollbar-width:thin] mask-[linear-gradient(#000_calc(100%-28px),transparent)]">
          {GROUPS.map(([g, kinds]) => {
            const list = project.elements.filter(e => kinds.includes(LAYER_NAME[e.kind])).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })); // D1, D2 … D10, not order added
            return list.length > 0 && [
              <span key={g} aria-hidden="true" className="mt-1.5 mb-0.5 text-[9.5px] font-semibold tracking-[.06em] text-muted-foreground uppercase">{g}</span>,
              ...list.map(e => {
                // Confirmed: light green with ✓ (user 2026-11-22), so the open ones stand out.
                const tip = `${e.label} — ${e.confirmedAt ? 'konstrukcija potvrđena' : 'čeka potvrdu konstrukcije'}`;
                return (
                  <Tooltip key={e.id} delayDuration={0}><TooltipTrigger asChild>
                    <Link role="listitem" to={`/element/${e.id}`} aria-current={e.id === el.id ? 'page' : undefined} aria-label={tip}
                      className={cn(buttonVariants({ variant: 'outline', size: 'icon' }), 'relative size-10 flex-none rounded-lg font-mono text-[12.5px] font-semibold text-foreground no-underline',
                        e.confirmedAt && STEP_DONE, 'aria-[current=page]:border-dark aria-[current=page]:bg-dark aria-[current=page]:text-white')}>
                      {e.label}
                      {e.confirmedAt && <span aria-hidden="true" className="absolute -top-[3px] -right-[3px] size-3.5 rounded-full bg-primary text-center text-[9px] leading-3.5 font-bold text-primary-foreground">✓</span>}
                    </Link>
                  </TooltipTrigger><TooltipContent side="right" sideOffset={10} arrow={false} className="rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">{tip}</TooltipContent></Tooltip>
                );
              }),
            ];
          })}
        </div>
      </nav>

      <div ref={splitRef} className="flex min-h-0 min-w-0 flex-1 max-[900px]:flex-col print:h-auto print:overflow-visible" key={el.id /* reset uncontrolled inputs per element */}>
        {/* left: the drawing / 3D stays in view; right: everything you read or change scrolls (user 2026-11-26) */}
        <div className={cn(COL, 'overflow-hidden max-[900px]:flex-[1_1_auto]! max-[900px]:overflow-visible')} style={{ flex: `0 0 ${split}%` }}>
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="m-0 text-2xl font-semibold">{el.label} · {isL(el) && el.kind === 'wall' ? 'Ugaoni L gornji (Г)' : TITLE[el.kind]}{ownName(el)}</h1>
            <span className="font-mono text-sm text-muted-foreground">{isL(el) ? `krak ${f(el.width)} × ${f(armB(el))} · ${f(el.height)} × ${f(el.depth)}` : `${f(el.width)} × ${f(el.height)} × ${f(el.depth)}`} {unit} · {LAYER_NAME[el.kind]} · zid {el.wallId}</span>
          </div>

          <section className={cn(CARD, 'min-h-0 flex-1! max-[900px]:flex-none!')} aria-label="Crtež elementa">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={CARD_H}>{view === 'draw' ? 'Konstrukcija — pogled spreda i presek' : 'Konstrukcija — 3D'}<Tip k="element.drawing" align="right" /></h2>
              {/* exploded 3D of this unit alone, as the site's element pictures (user 2026-11-25) */}
              <div className="flex items-center gap-2">
                {/* on every unit (user 2026-12-02); the Konfigurator cannot take a dishwasher front or a filler: shown greyed with the reason */}
                {el.front?.length || asRows(el)
                  ? <IconBtn to={`/prilagodjeni?element=${el.id}`} tip="Otvori u konfiguratoru" className={cn(OUTLINED, 'text-foreground')}><RailIcon d={RI.konfigurator} /></IconBtn>
                  : <IconBtn tip={`Otvori u konfiguratoru — ne može za ${el.kind === 'filler' ? 'filer' : 'front mašine za sudove'}; mere menjaš ovde, u „Mere i vrsta“`} aria-label="Otvori u konfiguratoru" aria-disabled="true" className={cn(OUTLINED, 'cursor-not-allowed opacity-50')}><RailIcon d={RI.konfigurator} /></IconBtn>}
                <IconBtn tip="Sačuvaj kao šablon" className={OUTLINED} onClick={() => { setSaved(null); setTpl({ name: `${cap(kindName(el))} ${el.width}${backCutout(project, el) ? ' sa izrezom' : ''}`, dims: true, mats: true, rules: false }); }}><RailIcon d={RI.sacuvaj} /></IconBtn>
                {/* step 4 mark (docs/TOK_PROJEKTA.md): next to Crtež / 3D, not in the project bar (user 2026-12-02); any later change takes it back */}
                <Tooltip><TooltipTrigger asChild>
                  {/* an icon like its neighbours (user 2026-12-02): outlined green circle = to confirm, filled green = confirmed */}
                  <Button variant="outline" size="icon" aria-pressed={!!el.confirmedAt} className={el.confirmedAt ? STEP_DONE : STEP_TODO}
                    aria-label={el.confirmedAt ? `${el.label} potvrđen` : `Potvrdi konstrukciju ${el.label}`}
                    onClick={() => patch({ confirmedAt: el.confirmedAt ? undefined : new Date().toISOString() })}>
                    {el.confirmedAt ? <CircleCheck className="fill-primary text-white" /> : <CircleCheck />}</Button>
                </TooltipTrigger><TooltipContent>{el.confirmedAt ? `${el.label}: konstrukcija je potvrđena — klik poništava` : `Potvrdi konstrukciju ${el.label} (korak 4 · Elementi)`}</TooltipContent></Tooltip>
                <Tabs value={view} onValueChange={v => setView(v as 'draw' | '3d')}>
                  <TabsList aria-label="Prikaz elementa"><TabsTrigger value="draw" className="px-3">Crtež</TabsTrigger><TabsTrigger value="3d" className="px-3">3D</TabsTrigger></TabsList>
                </Tabs>
              </div>
            </div>
            {view === 'draw'
              ? isL(el)
                // Ugaoni L (design UgaoniL): the two doors unfolded; the carcass is in the 3D tab and the parts table
                ? <div className="flex min-h-0 flex-1 items-center rounded-lg border border-[#EEEAE2] bg-[#FAF8F4] p-2.5"><LFrontDrawing el={el} parts={parts} opening={openingOf(project, el)?.kind} /></div>
                : <div className="flex min-h-0 flex-1 items-center [&_svg]:h-full [&_svg]:max-h-full max-[900px]:[&_svg]:h-auto"><CarcassDrawing el={el} rules={r} parts={parts} cutout={cutout} /></div>
              : <div className="relative min-h-[360px] flex-1 overflow-hidden rounded-lg print:hidden">
                  {/* assembled and closed first; "Otvori" swings the doors / pulls the drawers, "Rasklopi" takes it apart (user 2026-11-25) */}
                  <div className="absolute bottom-3 right-3 z-10 flex gap-2">
                    <Button variant="outline" size="sm" aria-pressed={opened} onClick={() => setOpened(a => !a)}>{opened ? <DoorClosed /> : <DoorOpen />}{opened ? 'Zatvori' : 'Otvori'}</Button>
                    <Button variant="outline" size="sm" aria-pressed={apart} onClick={() => setApart(a => !a)}>{apart ? <Shrink /> : <Expand />}{apart ? 'Sklopi' : 'Rasklopi'}</Button>
                  </div>
                  <Suspense fallback={null}>
                    <SceneGL key={el.id} project={{ ...project, room: { ...project.room, openings: [], obstacles: [] }, elements: [el] }} cam="iso" solid sel={null} onSel={() => {}} noOpen explode={apart ? 80 : 0} explodable open={opened} noPlinth={project.plinth !== 'unit'} selPart={selPart} onPart={setSelPart}
                      layers={{ walls: false, carcass: true, fronts: true, tops: false }} real={realPalette(project)} />
                  </Suspense>
                </div>}
          </section>

        </div>

        <Splitter label="Širina crteža" size={split} set={setSplit} range={splitRange} step={2}
          toSize={x => { const b = splitRef.current!.getBoundingClientRect(); return ((x - b.left) / b.width) * 100; }} />
        <div className={cn(COL, 'min-w-0 flex-1 max-[900px]:max-h-[42vh] max-[900px]:flex-[0_0_auto] max-[900px]:border-t max-[900px]:border-solid max-[900px]:border-border')}>
          {/* accordion (user 2026-11-26): everything open, each card folds; the cut list first */}
          <Accordion type="multiple" defaultValue={['krojna', 'okov', 'mere', 'pravila', 'sazetak']} className="flex flex-col gap-4">
          <Locked feature="cutlist" className="flex flex-col gap-4">
          <Fold id="krojna" label="Krojna lista elementa" title={`Krojna lista — ${el.label}`}>
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-sm text-muted-foreground">Kant: D = duža ivica, K = kraća ivica (1D = jedna duža, 2K = obe kraće)</span>
              <Button variant="outline" className="ml-auto" onClick={() => window.print()}><Printer />Štampaj nalepnice</Button>
            </div>
            <div className="overflow-x-auto">
              <Table className="min-w-[1000px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Poz.</TableHead><TableHead>Deo</TableHead><TableHead>Materijal</TableHead><TableHead className="text-right">Kom</TableHead>
                    <TableHead className="text-right"><span className="inline-flex items-center">Dužina<Tip k="element.length" align="up" /></span></TableHead>
                    <TableHead className="text-right">Širina</TableHead>
                    <TableHead><span className="inline-flex items-center">Kant<Tip k="element.cutList" align="up" /></span></TableHead>
                    <TableHead className="text-right">Za sečenje</TableHead><TableHead>Napomena</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parts.map(p => (
                    <TableRow key={p.pos} aria-selected={selPart === p.pos} onClick={() => setSelPart(selPart === p.pos ? null : p.pos)}
                      className={cn('cursor-pointer', selPart === p.pos ? '[&>td]:bg-ok-soft [&>td]:font-semibold' : p.note && '[&>td]:bg-[#FBF3EC]', !p.qty && '[&>td]:text-muted-foreground [&>td:nth-child(2)]:line-through')}>
                      <TableCell className={MONO}>{p.pos}</TableCell><TableCell>{p.name}</TableCell><TableCell>{matName(p.materialId)}</TableCell>
                      <TableCell className={NUM}>{p.qty}{p.planned !== undefined ? <div className="font-sans text-xs whitespace-nowrap text-warn-ink">{p.qty ? `bilo ${p.planned}` : 'obrisan'}</div> : null}</TableCell><TableCell className={NUM}>{f(p.length)}</TableCell><TableCell className={NUM}>{f(p.width)}</TableCell>
                      <TableCell className={MONO}>{edgeCode(p.edges, r, p.lCut)}</TableCell>
                      <TableCell className={NUM}>{f(p.cutLength)} × {f(p.cutWidth)}</TableCell>
                      <TableCell className="text-muted-foreground">{p.note ?? (r.followGrain && project.materials[p.materialId]?.grain ? 'šara ↑' : '')}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Fold>

          <Fold id="okov" label="Okov i repro materijal za element" title={`Okov i repro materijal — ${el.label}`} tip={<Tip k="element.hardware" align="left" />}>
            <div className="grid grid-cols-2 gap-x-7 text-sm">
              {hw.map(h => <div key={h.sku} className="flex justify-between gap-3 border-0 border-b border-solid border-line-soft py-[9px]"><span>{h.name}</span><span className="font-mono">{h.qty} {h.unit}</span></div>)}
            </div>
          </Fold>
          </Locked>

          <MeasureCard el={el} unit={unit} sharedPlinth={project.plinth !== 'unit'} materials={{ ...(katMats ?? workshopMaterials(prices)), ...project.materials }} onKind={setKind} toCeiling={heightToCeiling(project, el)}
            onChange={p => {
              // A workshop material picked for the first time is copied into the project (the project keeps its own catalogue).
              const own = katMats ?? workshopMaterials(prices); // a workshop picks from its catalogue (user 2026-12-02)
              const add = Object.values(p.materials ?? {}).filter((id): id is string => !!id && !project.materials[id] && !!own[id]);
              if (!add.length) { patch(p); return; }
              change(pr => ({ ...pr, materials: { ...pr.materials, ...Object.fromEntries(add.map(id => [id, own[id]])) },
                elements: pr.elements.map(e => (e.id === el.id ? { ...e, ...p } : e)) }));
            }} />

          <Fold id="pravila" label="Parametri konstrukcije" title="Pravila konstrukcije" tip={<Tip k="element.rules" align="left" />}>
            <div className="grid grid-cols-2 gap-3 max-[900px]:grid-cols-1">
              <RuleSelect label="Spoj" value={r.joint} onChange={v => setRules({ joint: v })} options={[
                ['screw', 'Holšraf 4 × 50 (upušten)'], ['dowel+confirmat', 'Tipl + konfirmat'], ['minifix', 'Ekscentar (minifix)', true], ['confirmat', 'Samo konfirmat', true]]} />
              <RuleSelect label="Pod" value={r.bottomMode} onChange={v => setRules({ bottomMode: v })} options={[
                ['between', 'Između stranica'], ['under', 'Ispod stranica']]} />
              <RuleSelect label="Poleđina" value={r.backMode} onChange={v => setRules({ backMode: v })} options={[
                ['nailed', `Lesonit 3 nabijen (−${r.backReduction} mm)`], ['groove', 'Lesonit 3 u nut', true], ['inset18', 'Iverica 18 upuštena', true]]} />
              <LenField label="Fuga fronti (mm)" value={r.frontGap} unit="mm" onCommit={v => setRules({ frontGap: Math.max(0, Math.min(10, v)) })} />
              <RuleSelect label="Kant korpusa" value={String(r.carcassEdge.thickness)} onChange={v => setRules({ carcassEdge: { ...r.carcassEdge, thickness: Number(v) } })} options={[
                ['0.8', '0,8 · samo prednja ivica'], ['2', 'ABS 2 · prednja ivica']]} />
              <RuleSelect label="Kant fronti" value={String(r.frontEdge.thickness)} onChange={v => setRules({ frontEdge: { ...r.frontEdge, thickness: Number(v) } })} options={[
                ['2', 'ABS 2 · sve 4 ivice'], ['1', 'ABS 1 · sve 4 ivice']]} />
              {drawer.heights.length > 0 && <>
                {/* drawer slide (docs/KONSTRUKCIJA.md "Fioke i klizači"): sets the box sizes; push-to-open takes the slide's push variant */}
                <RuleSelect label="Klizač fioke (cela kuhinja)" value={r.drawerSlide ?? DEFAULT_SLIDE} onChange={v => setRules({ drawerSlide: v })}
                  options={SLIDES.filter(x => !SLIDES.some(y => y.push === x.id)).map(x => [x.id, `${x.brand} · ${x.name}`] as [string, string])} />
                <LenField label="Rezerva dubine iza klizača (mm)" value={r.drawerDepthReserve ?? DEFAULT_DRAWER_DEPTH_RESERVE} unit="mm"
                  onCommit={v => setRules({ drawerDepthReserve: Math.max(0, Math.min(300, v)) })} />
                <p className="col-span-full m-0 text-sm text-muted-foreground">
                  {drawer.slide.brand} {drawer.slide.name} {drawer.box.nl} mm · sanduk {drawer.box.outer} × {drawer.box.length} spolja, {drawer.box.inner} unutra
                  {!drawer.box.fits && ' · klizač je duži od korpusa — proveri'}
                  {openingOf(project, el)?.kind === 'push' && !drawer.slide.push && ' · za otvaranje na pritisak još nema klizača sa potvrđenim merama — dodaj potiskivač ili izaberi klizač kad dobijemo tehnički list'}
                  {drawer.box.wide && ` · fioka je šira od dužine klizača (${drawer.box.nl}) — proizvođač to ne preporučuje`}
                  {!drawer.slide.verified && ' · odbijanja po vrsti klizača, proveri u tehničkom listu proizvođača'}
                </p>
              </>}
            </div>
            <Label className={CHECK}>
              <Checkbox checked={r.deductEdgeFromCutMinThickness <= 1} onCheckedChange={v => setRules({ deductEdgeFromCutMinThickness: v === true ? 1 : 100 })} />
              Mera za sečenje = gotova mera − debljina kanta (za kant ≥ 1 mm)
            </Label>
            <Label className={CHECK}>
              <Checkbox checked={r.followGrain} onCheckedChange={v => setRules({ followGrain: v === true })} />
              Prati smer šare (godova) na frontama
            </Label>
          </Fold>


          <Fold id="sazetak" label="Sažetak elementa" title={`Sažetak ${el.label}`} dark>
            <div className="grid grid-cols-2 gap-3.5">
              {[...areas].sort((a, b) => rank(a.materialId) - rank(b.materialId)).map(a => (
                <div key={a.materialId}><div className={SUM_L}>{a.materialId === el.materials.front ? 'Fronte' : matName(a.materialId)}</div><div className={SUM_V}>{decimal(a.areaM2)} m²</div></div>
              ))}
              {edges.length > 0 && <div><div className={SUM_L}>Kant {edgeLabel}</div><div className={SUM_V}>{edgeMeters} m</div></div>}
            </div>
            <Link to="/krojna-lista" className={cn(buttonVariants({ size: 'lg' }), 'bg-accent-on-dark text-foreground no-underline hover:bg-accent-on-dark/90')}>Cela krojna lista projekta</Link>
          </Fold>
          </Accordion>
        </div>
      </div>
      </div>

      {/* Part labels: hidden on screen; the print rule in index.css hides everything else. */}
      <div className="hidden w-full grid-cols-3 gap-[4mm] print:visible print:absolute print:top-0 print:left-0 print:grid print:**:visible" aria-hidden="true">
        {pieces.map(p => (
          <div key={`${p.pos}-${p.n}`} className="break-inside-avoid border border-solid border-black p-[3mm] text-[10pt]">
            <strong>{p.pos}</strong> {p.qty > 1 && <span>({p.n}/{p.qty})</span>}
            <div>{p.name} · {matName(p.materialId)}</div>
            <div className="font-mono">{f(p.length)} × {f(p.width)} · {edgeCode(p.edges, r, p.lCut)}</div>
            <div className="text-[12px]">{project.name}{p.note ? ` · ${p.note}` : ''}</div>
          </div>
        ))}
      </div>
      <Dialog open={tpl !== null} onOpenChange={o => { if (!o) setTpl(null); }}>
        {tpl && (
          <DialogContent>
            <DialogHeader>
            <DialogTitle>Sačuvaj kao šablon</DialogTitle>
            <DialogDescription>Šablon se pojavljuje u biblioteci 2D editora, u grupi „Moji šabloni”, za sve u radionici. Prevlačenjem ga dodaješ kao novi element sa istim merama.</DialogDescription>
            </DialogHeader>
            <label className={FIELD}>Naziv šablona
              <Input type="text" value={tpl.name} onChange={e => setTpl({ ...tpl, name: e.target.value })} className="font-normal" />
            </label>
            <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
              <legend className="mb-3 p-0 text-sm font-medium">Šta se čuva</legend>
              {([['dims', 'Mere, vrsta, fronte i otvaranje'], ['mats', 'Materijali i kant'], ['rules', 'Pravila konstrukcije ovog elementa (umesto pravila radionice)']] as const).map(([k, t]) => (
                <Label key={k} className={CHECK}><Checkbox checked={tpl[k]} onCheckedChange={v => setTpl({ ...tpl, [k]: v === true })} />{t}</Label>
              ))}
            </fieldset>
            <DialogFooter>
              <Button variant="outline" onClick={() => setTpl(null)}>Otkaži</Button>
              <Button disabled={!tpl.name.trim()} onClick={() => {
                const { id: _i, label: _l, wallId: _w, offset: _o, side: _s, materials, ...shape } = el;
                // shortcut: unchecking "Mere…" still keeps kind and width (a template needs them to be placed).
                const element = tpl.dims ? shape : { kind: el.kind, width: el.width, height: el.height, depth: el.depth };
                addTemplate({ name: tpl.name.trim(), element: { ...element, ...(tpl.mats && { materials }) }, ...(tpl.rules && { rules: project.rules }) });
                setSaved(tpl.name.trim()); setTpl(null);
              }}>Sačuvaj šablon</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
      {saved && (
        <div role="status" className="fixed right-5 bottom-5 z-[70] flex items-center gap-3 rounded-lg bg-dark px-4 py-3 text-sm text-background shadow-lg">
          <span>Šablon „{saved}” je u biblioteci › Moji šabloni.</span>
          <Link to="/projekat" className="font-semibold text-[#A9D6BA]">Otvori Prostor</Link>
          <Button variant="ghost" size="icon-sm" aria-label="Zatvori" className="text-background hover:bg-dark-2 hover:text-background" onClick={() => setSaved(null)}><X /></Button>
        </div>
      )}
    </div>
  );
}

function RuleSelect<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string, boolean?][]; onChange: (v: T) => void;
}) {
  return (
    <label className={FIELD}>{label}
      <Choice label={label} value={value} onChange={onChange} className="w-full font-normal" options={options.map(([v, t, soon]) => [v, soon ? `${t} (uskoro)` : t, soon] as const)} />
    </label>
  );
}

/**
 * design/Element.dc.html drawing, parametric: front view without fronts (sides, bottom, rails/top, shelves, legs, position numbers)
 * and a side section (side panel, rails, front strip, back with the pipe cutout), with dimension lines. Scale fits the design's boxes.
 */
export function CarcassDrawing({ el, rules, parts, cutout }: {
  el: Element; rules: ConstructionRules; parts: Part[]; cutout: { label: string; mid: number; h: number } | null;
}) {
  const { width: W, height: H, depth: D } = el;
  const k = Math.min(240 / W, 216 / H, 168 / D);
  const x0 = 60, y0 = 40, w = W * k, h = H * k, tk = rules.carcassThickness * k * 2; // panels drawn 2× thick, as in the design
  const legs = isHung(el) ? 0 : (el.legs ?? 0) * k;
  const posOf = (p?: Part) => p?.pos.split('-').pop();
  const find = (prefix: string) => parts.find(p => p.name.startsWith(prefix));
  const hasCarcass = !['appliance-front', 'filler'].includes(el.kind);
  const rails = ['base', 'sink', 'corner-blind', 'drawer', 'oven'].includes(el.kind);
  const shelves = el.shelves ?? 0;
  const under = rules.bottomMode === 'under';
  const sx = 400, d = D * k;
  const front = parts.find(p => /^(Krilo|Fronta)/.test(p.name));
  const back = find('Poleđina');
  const scale = Math.round(3 / k); // the design draws 0.3 px/mm and labels it 1:10
  const INK = '#1C1B19', MUTED = '#5F5A52';
  const sideH = under ? h - tk : h;
  return (
    <svg viewBox="0 0 640 380" role="img" className="h-auto w-full font-mono"
      aria-label={`${el.label}: pogled spreda na korpus ${W}×${H} sa označenim delovima i bočni presek dubine ${D}`}>
      {hasCarcass ? (
        <g>
          <rect x={x0} y={y0} width={tk} height={sideH} fill="#EADBC4" stroke={INK} />
          <rect x={x0 + w - tk} y={y0} width={tk} height={sideH} fill="#EADBC4" stroke={INK} />
          <rect x={under ? x0 : x0 + tk} y={y0 + h - tk} width={under ? w : w - 2 * tk} height={tk} fill="#E0CCAD" stroke={INK} />
          {(rails || el.kind === 'wall' || el.kind === 'tall') && <rect x={x0 + tk} y={y0} width={w - 2 * tk} height={tk} fill="#E0CCAD" stroke={INK} />}
          {Array.from({ length: shelves }, (_, i) => (
            <rect key={i} x={x0 + tk} y={y0 + ((i + 1) * h) / (shelves + 1) - tk / 2} width={w - 2 * tk} height={tk} fill="#E0CCAD" stroke={INK} />
          ))}
          {legs > 0 && <><rect x={x0 + 20} y={y0 + h} width={8} height={legs} fill={MUTED} /><rect x={x0 + w - 28} y={y0 + h} width={8} height={legs} fill={MUTED} /></>}
          <text x={x0 + w / 2} y={y0 + h / 2} textAnchor="middle" fontSize={12} fill={MUTED}>otvoreno — {kindName(el)}</text>
          {find('Stranica') && <text x={x0 - 20} y={y0 + h / 2} textAnchor="end" fontSize={11} fill={INK}>{posOf(find('Stranica'))}</text>}
          {find('Pod') && <text x={x0 + w / 2} y={y0 + h + 14} textAnchor="middle" fontSize={11} fill={INK}>{posOf(find('Pod'))} pod</text>}
          {rails && find('Vezni') && <text x={x0 + w / 2} y={y0 - 6} textAnchor="middle" fontSize={11} fill={INK}>{posOf(find('Vezni'))} · vezni komad ×{find('Vezni')!.qty}</text>}
        </g>
      ) : (
        <rect x={x0} y={y0} width={w} height={h} fill="#EADBC4" stroke={INK} />
      )}
      <line x1={x0} y1={310} x2={x0 + w} y2={310} stroke={INK} />
      <line x1={x0} y1={304} x2={x0} y2={316} stroke={INK} /><line x1={x0 + w} y1={304} x2={x0 + w} y2={316} stroke={INK} />
      <text x={x0 + w / 2} y={330} textAnchor="middle" fontSize={12} fontWeight={600}>{W}</text>
      <line x1={20} y1={y0} x2={20} y2={y0 + h} stroke={INK} />
      <line x1={14} y1={y0} x2={26} y2={y0} stroke={INK} /><line x1={14} y1={y0 + h} x2={26} y2={y0 + h} stroke={INK} />
      <text x={12} y={y0 + h / 2} fontSize={12} fontWeight={600} transform={`rotate(-90 12 ${y0 + h / 2})`} textAnchor="middle">{H}</text>

      {hasCarcass && (
        <g>
          <rect x={sx} y={y0} width={d} height={h} fill="#EADBC4" stroke={INK} />
          {back && <rect x={sx + d} y={y0} width={1.5} height={h} fill={INK} />}
          {rails && <>
            <rect x={sx} y={y0} width={100 * k} height={tk} fill="#E0CCAD" stroke={INK} />
            <rect x={sx + d - 100 * k} y={y0} width={100 * k} height={tk} fill="#E0CCAD" stroke={INK} />
          </>}
          {front && <rect x={sx - tk / 2} y={y0} width={tk / 2} height={h} fill="#BFC3C7" stroke={INK} />}
          {cutout && (() => {
            const ch = cutout.h * k, cy = y0 + h - cutout.mid * k - ch / 2;
            return <>
              <rect x={sx + d + 1.5} y={cy} width={2} height={ch} fill="#2E6B4E" />
              <rect x={sx + d + 6} y={cy} width={54} height={ch} fill="none" stroke="#2E6B4E" strokeDasharray="4 3" />
              <text x={sx + d + 33} y={cy + ch / 2 - 4} textAnchor="middle" fontSize={10} fill="#2E6B4E">izrez</text>
              <text x={sx + d + 33} y={cy + ch / 2 + 10} textAnchor="middle" fontSize={10} fill="#2E6B4E">{cutout.label}</text>
            </>;
          })()}
          <text x={sx + d / 2} y={y0 + h / 2} textAnchor="middle" fontSize={11} fill={MUTED}>stranica (presek)</text>
          {front && <text x={sx - 16} y={y0 + h / 2} textAnchor="end" fontSize={11} fill={INK}>{posOf(front)}</text>}
          {/* under the section, right-aligned: starting right of it ran past the 640 viewBox for deep units */}
          {back && <text x={sx + d} y={y0 + h + 14} textAnchor="end" fontSize={11} fill={INK}>{posOf(back)} poleđina</text>}
          <line x1={sx} y1={310} x2={sx + d} y2={310} stroke={INK} />
          <line x1={sx} y1={304} x2={sx} y2={316} stroke={INK} /><line x1={sx + d} y1={304} x2={sx + d} y2={316} stroke={INK} />
          <text x={sx + d / 2} y={330} textAnchor="middle" fontSize={12} fontWeight={600}>{D}</text>
        </g>
      )}
      <text x={60} y={366} fontSize={11} fill={MUTED}>Razmera 1:{scale} · fronte nisu prikazane u preseku</text>
    </svg>
  );
}

// "Mere i vrsta" (design/screens/Element.html, DESIGN_SPEC §10).
const KINDS: [ElementKind, string][] = [
  ['base', 'Donji'], ['sink', 'Sudopera'], ['drawer', 'Fiokar'], ['oven', 'Rerna'], ['corner-blind', 'Ugaoni (slepi)'], ['corner-l', 'Ugaoni L (Г)'],
  ['appliance-front', 'Fronta aparata'], ['filler', 'Filer'], ['wall', 'Gornji'], ['tall', 'Visoki'],
];
const NO_SHELVES = new Set<ElementKind>(['sink', 'filler', 'appliance-front']); // as the design
const GAP = 3; // between drawer fronts
const ROW_NAME: Record<string, string> = { door: 'krilo', door2: '2 krila', drawer: 'fioka', app: 'aparat', hood: 'aspirator', glass: 'staklo', open: 'otvoreno', lift: 'kip', panel: 'panel' };

function MeasureCard({ el, unit, materials, onChange, onKind, toCeiling, sharedPlinth }: {
  /** plinth cut per run (project setting "po nizu"): not this unit's — say so under the measures */ sharedPlinth?: boolean;
  el: Element; unit: Unit; materials: Project['materials']; onChange: (p: Partial<Element>) => void; onKind: (k: ElementKind) => void;
  /** Carcass height up to the ceiling / slope (wall and tall units). */ toCeiling: number | null;
}) {
  const project = useProject(s => s.project)!;
  const up = el.kind === 'wall';
  const fronts = el.drawerFronts ?? [];
  const space = el.height - 4, used = fronts.reduce((s, h) => s + h, 0) + Math.max(0, fronts.length - 1) * GAP;
  // First drawer 176, the rest share what is left.
  const spread = (n: number) => { const rest = n > 1 ? Math.floor((space - 176 - (n - 1) * GAP) / (n - 1)) : space; return n > 1 ? [176, ...Array(n - 1).fill(rest)] : [space]; };
  const mats = (pred: (k: string) => boolean) => Object.values(materials).filter(m => pred(m.kind));
  const matSelect = (label: string, key: 'carcass' | 'front' | 'back', list: typeof materials[string][]) => (
    <label className={FIELD}>{label}
      <Choice label={label} value={el.materials[key] ?? ''} className="w-full font-normal" onChange={v => onChange({ materials: { ...el.materials, [key]: v } })}
        options={list.map(m => [m.id, m.name] as const)} />
    </label>
  );
  return (
    <Fold id="mere" label="Mere i vrsta elementa" title="Mere i vrsta" tip={<Tip k="element.measures" />}>
      <div role="group" aria-label="Vrsta elementa" className={GROUP}>
        <span className="inline-flex items-center">Vrsta</span>
        <SegmentedControl className="flex-wrap" variant="outline" size="sm" spacing={1} itemClass="font-normal" options={KINDS} value={el.kind} onChange={onKind} />
      </div>
      {isL(el) ? <LFields el={el} unit={unit} onChange={onChange} /> : <>
      <div className="grid grid-cols-3 gap-3">
        <LenField label="Širina" value={el.width} unit={unit} onCommit={w => onChange({ width: Math.max(50, Math.min(1200, w)) })} />
        <LenField label="Visina korpusa" value={el.height} unit={unit} onCommit={v => onChange({ height: v })} />
        <LenField label="Dubina" value={el.depth} unit={unit} onCommit={v => onChange({ depth: v })} />
        {up || isHung(el) ? <LenField label="Od poda (donja ivica)" value={el.elevation} unit={unit} onCommit={v => onChange({ elevation: v })} />
          : <LenField label="Nogice (od poda)" value={el.legs} unit={unit} onCommit={v => onChange({ legs: v || undefined })} />}
        <label className={FIELD}>{NO_SHELVES.has(el.kind) ? 'Fahovi (ne koristi se)' : 'Fahovi'}
          <Input type="text" className="font-mono font-normal read-only:bg-muted read-only:text-muted-foreground" inputMode="numeric" value={NO_SHELVES.has(el.kind) ? 0 : el.shelves ?? 0} readOnly={NO_SHELVES.has(el.kind)}
            onChange={e => onChange({ shelves: Math.min(6, num(e.target.value)) })} />
        </label>
        {/* corner units (docs/KONSTRUKCIJA.md "Ugaoni elementi"): blind part on the corner side, door beside it; wall: 0 = not a corner unit */}
        {(el.kind === 'corner-blind' || up) && (
          <LenField label={up ? 'Slepi deo (gornji ugaoni)' : 'Slepi deo (ugao)'} value={el.blindWidth ?? 0} unit={unit}
            onCommit={v => onChange(v > 0 ? { blindWidth: Math.min(v, el.width - 200), doors: 1 } : { blindWidth: undefined })} />
        )}
      </div>
      </>}
      {!up && sharedPlinth && (el.legs ?? 0) > 0 && (
        <p className="m-0 text-sm text-muted-foreground">Sokla je zajednička za ceo niz (podešavanje projekta „po nizu“): seče se u krojnoj listi kuhinje, pa nije u krojnoj listi ovog elementa i ne prikazuje se u njegovom 3D.</p>
      )}
      {(el.kind === 'corner-blind' || (up && el.blindWidth)) && (
        <p className="m-0 text-sm text-muted-foreground">Slepi deo najmanje: dubina elementa ispred + fronta + maska 50 — donji {fmt(blindFor(560), unit)}, gornji {fmt(blindFor(320), unit)} {unit}. Provera rasporeda javlja ako krilo udara.</p>
      )}
      {toCeiling !== null && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2" role="status">
          <span>{toCeiling > el.height ? 'Do plafona može' : 'Ne staje ispod plafona — najviše'}: visina <strong className="font-mono">{fmt(toCeiling, unit)} {unit}</strong></span>
          <Button variant="outline" size="sm" onClick={() => onChange({ height: toCeiling })}>{toCeiling > el.height ? 'Podigni do plafona' : 'Smanji do plafona'}</Button>
        </div>
      )}
      {el.front ? (
        // Elements with front rows (Konfigurator, catalog) are edited where the rows are: doors / drawerFronts below do not apply.
        <div className={GROUP}>
          <span className="inline-flex items-center">Fronta, odozgo</span>
          <div className="flex flex-wrap gap-1">
            <span className="font-mono font-normal">{frontRows(el).map(({ row, h }) => `${ROW_NAME[row.type] ?? row.type} ${h}`).join(' · ')}</span>
            <Button asChild variant="outline" size="sm" className="ml-auto no-underline"><Link to={`/prilagodjeni?element=${el.id}`}>Uredi u konfiguratoru</Link></Button>
          </div>
        </div>
      ) : <>
      {/* any unit opens in the Konfigurator (user 2026-11-25); saving turns it into front rows (engine asRows) */}
      {asRows(el) && (
        <div className={GROUP}>
          <span className="inline-flex items-center">Fronta i unutrašnjost</span>
          <Button asChild variant="outline" size="sm" className="ml-auto no-underline"><Link to={`/prilagodjeni?element=${el.id}`}>Uredi u konfiguratoru</Link></Button>
        </div>
      )}
      {hasHingedDoors(el) && (
        <div className="grid grid-cols-2 gap-2.5 max-[520px]:grid-cols-1">
          {/* shortcut: a tall unit is always fridge + upper door (2 doors on one side), so only the side is offered. */}
          {el.kind !== 'tall' && (
            <div role="group" aria-label="Broj krila" className={GROUP}>
              <span className="inline-flex items-center">Krila</span>
              <SegmentedControl variant="outline" size="sm" spacing={1} itemClass="min-w-10 font-normal" options={[[1, '1'], [2, '2']] as const} value={el.doors}
                onChange={n => onChange({ doors: n, hinge: n === 2 ? 'LR' : 'L' })} />
            </div>
          )}
          <div role="group" aria-label="Otvaranje" className={GROUP}>
            <span className="inline-flex items-center">Otvaranje (gledano spreda)</span>
            <SegmentedControl variant="outline" size="sm" spacing={1} itemClass="font-normal" value={el.hinge ?? 'L'} onChange={h => onChange({ hinge: h })}
              options={el.doors === 2 && el.kind !== 'tall' ? [['LR', '2 krila']] as const : [['L', 'Levo'], ['R', 'Desno']] as const} />
          </div>
        </div>
      )}
      {(el.kind === 'drawer' || el.kind === 'oven') && (
        <div className={GROUP}>
          <span className="inline-flex items-center">Fronte fioka, odozgo (mm)<Tip k="element.drawers" /></span>
          <div className="flex flex-wrap gap-1">
            {fronts.map((h, i) => (
              <Input key={`${i}-${h}`} type="text" inputMode="numeric" aria-label={`Fioka ${i + 1}`} defaultValue={h} className="w-[72px] font-mono font-normal"
                onBlur={e => onChange({ drawerFronts: fronts.map((x, j) => (j === i ? num(e.target.value) : x)) })} />
            ))}
            <Button variant="outline" className="border-dashed" onClick={() => onChange({ drawerFronts: spread(fronts.length + 1) })}><Plus />Fioka</Button>
            <Button variant="outline" onClick={() => onChange({ drawerFronts: spread(Math.max(1, fronts.length)) })}>Raspodeli</Button>
          </div>
          {/* Within 4 mm below the front height is fine (design: 714 of 716 ✓). */}
          <span className={cn('text-xs font-normal', used <= space && space - used <= 4 ? 'text-ok' : 'text-accent-ink')}>
            Zbir {fronts.reduce((s, h) => s + h, 0)} + {Math.max(0, fronts.length - 1)} fuge × {GAP} = {used} · visina fronti {space} {used <= space && space - used <= 4 ? '✓' : '✗'}
          </span>
        </div>
      )}
      </>}
      <div className="grid grid-cols-3 gap-3">
        {matSelect('Korpus', 'carcass', mats(k => k !== 'hdf'))}
        <FrontDecorField project={project} el={el} onChange={onChange} />
        {matSelect('Poleđina', 'back', mats(k => k === 'hdf'))}
      </div>
      <NameField el={el} onChange={onChange} />
      <label className={FIELD}>Napomena (ide u krojnu listu i na nalepnice)
        <Textarea rows={2} className="font-normal" defaultValue={el.note} onBlur={e => onChange({ note: e.target.value.trim() || undefined })} />
      </label>
    </Fold>
  );
}

/** Ugaoni L measures (design UgaoniL): arms, depth, height, legs, shelves, the side door's arm; a short arm warns (never blocks). */
function LFields({ el, unit, onChange }: { el: Element; unit: Unit; onChange: (p: Partial<Element>) => void }) {
  const up = el.kind === 'wall', tf = 18, B = armB(el), min = minArm(el.depth, up), clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const doors = lDoors(el, 3, tf), side = el.sideDoor ?? 'A';
  const short = ([['A', el.width], ['B', B]] as const).filter(([, v]) => v < min);
  const angle = lCorner(useProject(st => st.project)!.room, el)?.angle;
  const bad = (k: 'A' | 'B') => short.some(([x]) => x === k) ? 'border-[#C4320A]' : undefined;
  return <>
    <div className="grid grid-cols-3 gap-3">
      <LenField label="Krak A" value={el.width} unit={unit} inputClass={bad('A')} onCommit={v => onChange({ width: clamp(v, up ? 400 : 600, 1400) })} />
      <LenField label="Krak B" value={B} unit={unit} inputClass={bad('B')} onCommit={v => onChange({ armB: clamp(v, up ? 400 : 600, 1400) })} />
      <LenField label="Dubina" value={el.depth} unit={unit} onCommit={v => onChange({ depth: clamp(v, up ? 200 : 300, 700) })} />
      <LenField label="Visina korpusa" value={el.height} unit={unit} onCommit={v => onChange({ height: clamp(v, up ? 200 : 500, up ? 1400 : 1000) })} />
      {up ? <LenField label="Od poda (donja ivica)" value={el.elevation} unit={unit} onCommit={v => onChange({ elevation: v })} />
        : <LenField label="Nogice (od poda)" value={el.legs} unit={unit} onCommit={v => onChange({ legs: v || undefined })} />}
      <label className={FIELD}>Broj fahova
        <Input type="text" className="font-mono font-normal" inputMode="numeric" value={el.shelves ?? 1} onChange={e => onChange({ shelves: Math.min(3, num(e.target.value)) })} />
      </label>
    </div>
    <div role="group" aria-label="Krilo uz bok" className={GROUP}>
      <span className="inline-flex items-center">Krilo uz bok (šarke 170°)</span>
      <SegmentedControl label="Strana šarki" variant="outline" size="sm" spacing={1} itemClass="font-normal" value={side} onChange={k => onChange({ sideDoor: k === 'A' ? undefined : k })}
        options={[['A', 'Na kraju kraka A'], ['B', 'Na kraju kraka B']] as const} />
    </div>
    {short.map(([k, v]) => (
      <p key={k} role="alert" className="m-0 rounded-lg bg-[#FBE3D3] px-2.5 py-2 text-[13px] text-[#7C2D0A]">
        <strong>Krak {k} {v} je kraći od {min}</strong> (dubina {el.depth} + {min - el.depth}): krilo bi bilo {doors[k]} mm. Povećaj krak ili smanji dubinu. <span className="opacity-80">Upozorenje, unos nije blokiran.</span>
      </p>
    ))}
    {angle !== undefined && Math.abs(angle - 90) >= 0.5 && (
      <p role="note" className="m-0 rounded-lg bg-[#FFF4D6] px-2.5 py-2 text-[13px] text-[#7A5300]">Ugao zidova nije 90° ({String(angle).replace('.', ',')}°): L se crta pod pravim uglom, razliku pokriva maska / lajsna.</p>
    )}
    <p className="m-0 text-[13px] leading-normal text-muted-foreground">Okov: <strong className="text-foreground">2 šarke 170°</strong>, <strong className="text-foreground">2 šarke krilo na krilo</strong>, 1 ručka (na slobodnom krilu), <strong className="text-foreground">{up ? '2 para vešaljki (po jedan na svakom zidu)' : '6 nogica'}</strong>, tipl / konfirmat kao korpus.</p>
  </>;
}
