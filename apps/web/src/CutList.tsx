// Project cut list, laid out as design/screens/KrojnaLista.html: sheet / worktop / edge cards, parts by material (or element),
// hardware, appliances and niches, first-sheet cutting layout, order panel (CSV + Excel + PDF: download, e-mail, Viber / WhatsApp).
import {
  accessories, edgeCode, edgeTotals, edgeType, frontEdgeFor, cutSheets, format, generateParts, hardware, mergeParts, PRESETS, sheetEstimate, worktops,
  type CutSheet, type Element, type ExtraPart, panelBoards, WALL_BOARD, wallPanels, type HardwareLine, type Part, type Project, fitMaterials, wallFit } from 'engine';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useCatalog, useWorkshopCatalog } from './catalogData';
import { useSuppliers } from './suppliers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Check, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { APP, SegmentedControl } from './ui';
import { Locked } from './locks';
import { Header } from './Header';
import { useResumed } from './projects';
import { Tip } from './help';
import { KIND_NAME, ownName, parseLength } from './labels';
import { groupOf } from './look';
import { markProject, useProject } from './store';
import { downloadFiles, useShare } from './share';
import { fileSlug, orderFiles, orderRef } from './orderPackage';
import { ExportSettingsDialog, exportSettingsOf, exportSummary } from './ExportSettingsDialog';
import { useWorkshop } from './workshop';

type Row = { key: string; name: string; who: string; qty: number; length: number; width: number; edges: Part['edges']; lCut?: Part['lCut']; note?: string; positions: string[] };
type Slot = keyof Element['materials'];

const decimal = (n: number, d = 2) => n.toLocaleString('sr-Latn', { maximumFractionDigits: d, minimumFractionDigits: d === 1 ? 1 : 0 });
const ROLE: Record<Slot, string> = { carcass: 'korpus', front: 'fronte', back: 'poleđina', drawerBottom: 'fioke (stranice, pod)' };
const sheetsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'ploča' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'ploče' : 'ploča');
const partsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'deo' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'dela' : 'delova');
// shortcut: niche and cutout sizes are typical catalogue values until appliances have their own data (design: "iz kataloga aparata").
const APPLIANCES: [Element['kind'], (e: Element) => [string, string][]][] = [
  ['oven', e => [[`Ugradna rerna · ${e.label}`, 'niša 560 × 595'], [`Ugradna ploča 60 · ${e.label}`, 'izrez [PO MODELU]']]],
  ['appliance-front', e => [[`Ugradna MSP 60 · ${e.label}`, 'niša 600 × 820']]],
  ['tall', e => [[`Ugradni frižider · ${e.label}`, 'niša 560 × 1780']]],
  ['sink', e => [[`Sudopera 1 korito · ${e.label}`, 'izrez [PO MODELU]']]],
];

/** Hardware lines as the design lists them (hinge + plate, legs + clips…). */
function hardwareRows(hw: HardwareLine[]): [string, string][] {
  const q = (sku: string) => hw.filter(h => h.sku === sku || h.sku.startsWith(sku + '-')).reduce((s, h) => s + h.qty, 0);
  const legs = hw.find(h => h.sku.startsWith('nogica-'));
  const rows: [string, string, number][] = [
    [`${hw.find(h => h.sku.startsWith('sarka'))?.name ?? 'Šarka'} + pločica`, `${q('sarka')} kpl`, q('sarka')],
    // one line per slide model + length (depth of the carcass picks the length)
    ...hw.filter(h => h.sku.startsWith('klizac-')).map((h): [string, string, number] => [`${h.name} (par)`, `${h.qty} par${h.qty === 1 ? '' : 'a'}`, h.qty]),
    [`${legs?.name.replace(', podesiva', '')} + klipsa za soklu`, `${legs?.qty} + ${q('klipsa-sokla')}`, legs?.qty ?? 0],
    ['Nosač faha', `${q('nosac-police')} kom`, q('nosac-police')],
    ['Vešaljka za gornji element (par)', `${q('vesaljka-par')} para`, q('vesaljka-par')],
    ...hw.filter(h => /^(rucka|profil-vrh|potiskivac|kip-|alu-ram)/.test(h.sku)).map((h): [string, string, number] => [h.name, `${String(h.qty).replace('.', ',')} ${h.unit}`, h.qty]),
    ['Tipl 8 × 35', `${q('tipl-8x35')} kom`, q('tipl-8x35')],
    ['Konfirmat 7 × 50', `${q('konfirmat-7x50')} kom`, q('konfirmat-7x50')],
    ['Ekscentar 15 mm (kućište + klin)', `${q('ekscentar-15')} kom`, q('ekscentar-15')],
    ['Šraf 3,5 × 16', `${q('sraf-3.5x16')} kom`, q('sraf-3.5x16')],
    // holšraf (upušten) — one line per size, name from the engine
    ...hw.filter(h => h.sku.startsWith('holsraf-')).map((h): [string, string, number] => [h.name, `${h.qty} kom`, h.qty]),
    ['Klamerica za poleđinu', `${q('klamerica')} kom`, q('klamerica')],
    ['Aluminijumska podloga za sudoperu', `${q('alu-podloga-sudopera')} kom`, q('alu-podloga-sudopera')],
  ];
  return rows.filter(r => r[2] > 0).map(([a, b]) => [a, b]);
}

// Layout classes; controls are stock shadcn (docs/SHADCN_EVERYWHERE.md). Cards and sections use the Card look.
const CARD = 'rounded-xl border bg-card p-4 shadow-sm';
const CARD_T = 'text-sm text-muted-foreground';
const CARD_V = 'mt-1 font-mono text-[26px] font-semibold';
// content-box like the design: flex sizes depend on it
const BOX = 'box-content flex min-w-0 flex-col gap-3.5 rounded-xl border bg-card p-6 shadow-sm';
const BOX_HEAD = 'flex flex-wrap items-baseline gap-3';
const BOX_SUB = 'text-sm text-muted-foreground';
const H2 = 'm-0 flex items-center text-lg font-semibold';
const LINE = 'flex justify-between gap-3 border-0 border-b border-solid border-line-soft py-2 text-sm';
const NOTE = 'mt-2 mb-0 text-sm leading-normal text-muted-foreground';
// Buttons on the dark send panel: outline on dark, main action in accent-on-dark.
const SEND = 'flex-[1_1_140px] border-muted-foreground bg-transparent text-background hover:bg-dark-2 hover:text-background';
const SEND_MAIN = 'flex-[1_1_140px] bg-accent-on-dark text-foreground hover:bg-accent-on-dark/90';

export function CutList() {
  const { project, change } = useProject();
  const [view, setView] = useResumed<'material' | 'element'>('cutlist.tab', 'material');
  const [exportOpen, setExportOpen] = useState(false);
  const workshopCols = useWorkshop(s => s.exportHideCols);
  // the workshop's suppliers (Katalog i cene → Dobavljači; before the catalogue move, the old list) — was a placeholder
  useWorkshopCatalog();
  const catSuppliers = useCatalog(s => s.suppliers), oldSuppliers = useSuppliers(s => s.list), navigate = useNavigate();
  const shops: { id: string; name: string; email?: string }[] = catSuppliers.some(x => !x.archived) ? catSuppliers.filter(x => !x.archived) : oldSuppliers;
  const [shopId, setShopId] = useState<string>();
  const shop = shops.find(x => x.id === shopId) ?? shops[0];
  const [busy, setBusy] = useState(false);
  const [sendMsg, setSendMsg] = useState<string | null>(null);
  const { share, ready, retry, note } = useShare();
  // Deleting a line asks first and can be taken back (user 2026-12-02: "brisanje mora sa upozorenjem i da ima undo").
  const [asked, setAsked] = useState<Row | null>(null);
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), 8000); return () => clearTimeout(t); }, [toast]);
  if (!project) return <Navigate to="/brzi-start" replace />;

  const unit = project.unit;
  const f = (mm: number) => format(mm, unit);
  const parts = generateParts(project);
  const merged = mergeParts(parts);
  const sheets = sheetEstimate(parts, project.materials, project.rules);
  const edges = edgeTotals(parts, project.rules, project.materials);
  // Band type (user 2026-11-20): in the card title when all bands are the same type (one line fits), else per band.
  const bandType = (e: (typeof edges)[number]) => edgeType(e.edge.material);
  const oneType = edges.every(e => bandType(e) === bandType(edges[0]));
  const hw = hardware(project);
  const dims = PRESETS[project.presetId === 'none' ? 'workshop' : project.presetId];
  const tops = worktops(project, dims.worktopDepth, dims.worktopThickness), panels = wallPanels(project, dims.worktopThickness, dims.worktopDepth);
  const acc = accessories(project, dims.worktopDepth, dims.worktopThickness);
  const pieces = parts.reduce((s, p) => s + p.qty, 0);
  const plinth = parts.filter(p => p.name === 'Sokla'), plinthRuns = plinth.filter(p => !project.elements.some(e => e.id === p.elementId));
  const matName = (id: string) => project.materials[id]?.name ?? id;

  // Materials in slot order (carcass, front, back, drawer bottoms), each with the role it plays.
  const slots: [string, Slot][] = [];
  for (const slot of ['carcass', 'front', 'back', 'drawerBottom'] as Slot[])
    for (const el of project.elements) {
      const id = el.materials[slot];
      if (id && !slots.some(([m]) => m === id) && parts.some(p => p.materialId === id)) slots.push([id, slot]);
    }
  const title = (id: string) => `${matName(id)} · ${ROLE[slots.find(([m]) => m === id)?.[1] ?? 'carcass']}`;
  const colour = (id?: string) => (id ? matName(id).split(' ')[2] ?? '' : '');

  const groups: { title: string; rows: Row[]; material?: string }[] = view === 'material'
    ? slots.map(([id]) => ({
      title: title(id), material: id,
      rows: merged.filter(m => m.materialId === id).map((m, i) => ({ ...m, key: `${id}-${i}`, name: m.note ? `${m.name} (${m.note})` : m.name, who: m.elementIds.join(' ') })),
    }))
    : project.elements.map(el => ({
      title: `${el.label} · ${KIND_NAME[el.kind]} ${el.width}${ownName(el)}`,
      rows: parts.filter(p => p.elementId === el.id).map(p => ({ ...p, key: p.pos, name: p.note ? `${p.name} (${p.note})` : p.name, who: p.pos, positions: [p.pos] })),
    })).filter(g => g.rows.length).concat(plinthRuns.length ? [{ title: 'Sokla po nizu', rows: plinthRuns.map(p => ({ ...p, key: p.pos, name: p.name, who: p.pos, positions: [p.pos] })) }] : [])
      .concat([{ title: 'Dodato ručno', rows: parts.filter(p => /^R\d/.test(p.pos)).map(p => ({ ...p, key: p.pos, name: `${p.name} (${p.note})`, who: p.pos, positions: [p.pos] })) }]);

  // Rows changed by hand (user 2026-12-02: add and delete lines before the export): added = Project.extraParts,
  // a computed line deleted = its element's override qty 0 (brought back here or in the unit's own list).
  const removeRow = (r: Row) => {
    const before = project, touched = new Set(parts.filter(x => r.positions.includes(x.pos)).map(x => x.elementId));
    change(q => removeLines(q, r.positions, parts));
    // undo puts back only this line (other edits made meanwhile stay): the extra parts and the touched units' overrides as they were
    setToast({ text: `Obrisan red „${r.name}“ (${r.qty} kom)`, undo: () => change(q => ({ ...q, extraParts: before.extraParts,
      elements: q.elements.map(e => (touched.has(e.id) ? { ...e, overrides: before.elements.find(x => x.id === e.id)?.overrides } : e)) })) });
  };
  const deleted = project.elements.reduce((n, e) => n + (e.overrides ?? []).filter(o => o.qty === 0).length, 0);
  const bringBack = () => change(q => ({ ...q, elements: q.elements.map(e => (e.overrides?.some(o => o.qty === 0)
    ? { ...e, overrides: e.overrides.map(o => (o.qty === 0 ? { ...o, qty: undefined } : o)).filter(o => o.qty !== undefined || o.note) } : e)) }));
  const addRow = (x: ExtraPart) => change(q => ({ ...q, extraParts: [...(q.extraParts ?? []), x] }));
  const edgeFor = (materialId: string) => (project.elements.some(e => e.materials.front === materialId) ? project.rules.frontEdge : project.rules.carcassEdge).thickness;

  const first = project.elements[0]?.materials;
  const edgeColour = (t: number) => colour(t === project.rules.frontEdge.thickness ? first?.front : first?.carcass);
  // fronts in more decors (user 2026-12-02): one band per decor, named by its decor code
  const bandName = (e: (typeof edges)[number]) => (edges.filter(x => x.edge.thickness === e.edge.thickness).length > 1 ? e.edge.material.replace(/^ABS /, '') : edgeColour(e.edge.thickness));
  const edgeSummary = edges.map(e => `${e.orderMeters} m · ${decimal(e.edge.thickness)}${oneType || !bandType(e) ? '' : ` ${bandType(e)}`} ${bandName(e)}`).join(' + ');
  // a front decor's card: its own band and the unit groups it is on
  const frontBand = (id: string) => { const b = frontEdgeFor(project.rules, project.materials[id]); return edges.find(e => e.edge.thickness === b.thickness && e.edge.material === b.material); };
  const frontGroups = (id: string) => [...new Set(project.elements.filter(e => e.materials.front === id).map(e => groupOf(e)))].join(' + ');
  const decorCount = new Set(project.elements.map(e => e.materials.front)).size;

  // Cutting layout: the carcass material over all sheets; the preview shows sheet 1, like the design.
  const carcassId = slots[0]?.[0];
  const carcassSheet = carcassId ? project.materials[carcassId]?.sheet : undefined;
  const cut = carcassId && carcassSheet ? cutSheets(parts.filter(p => p.materialId === carcassId), carcassSheet,
    { rotate: !(project.rules.followGrain && project.materials[carcassId]?.grain) }) : null;
  const layout = cut?.sheets[0];

  const ref = orderRef(project), fileBase = `krojna-lista-${fileSlug(ref)}`; // no customer data for the saw shop
  // Podešavanje izvoza: every board of the files (slot boards first, then those only hand-added parts use)
  const boards = [...new Set([...slots.map(([id]) => id), ...parts.map(p => p.materialId)])].map(id => ({ id, t: `${matName(id)} — ${ROLE[slots.find(([m]) => m === id)?.[1] ?? 'carcass']}` }));
  const send = exportSettingsOf(project, workshopCols ?? []), summary = exportSummary(send, boards.length);
  const deliver = async (how: 'download' | 'mail' | 'chat') => {
    setBusy(true); setSendMsg(null);
    try {
      const files = await orderFiles(project, send, fileBase, shop?.name);
      if (!files.length) { setSendMsg('Ništa za slanje — izaberi sekcije i ploče u „Podesi izvoz…“.'); return; }
      const subject = `Narudžbina — ${ref}`;
      const body = `Poštovani,\n\nu prilogu je krojna lista za „${ref}“ (${pieces} delova${sheets.length ? ', ' + sheets.map(s => `${matName(s.materialId)}: ${s.sheets}`).join(', ') : ''}).\nCSV je za program pilane, PDF za pregled.\n\nHvala`;
      markProject({ cutListSent: true }); // downloaded or shared for the saw shop
      if (how !== 'download' && await share({ files, title: subject, text: body })) return;
      downloadFiles(files, fileSlug(ref)); // several files: one ZIP nalog-xxxxxx.zip
      if (how === 'mail') window.location.href = `mailto:${shop?.email ?? ''}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body + '\n\n(Fajlovi su preuzeti — priložite ih.)')}`;
      if (how === 'chat') setSendMsg('Fajlovi su preuzeti — priloži ih u Viber ili WhatsApp.');
    } catch (err) {
      console.error(err);
      setSendMsg('Fajlovi nisu napravljeni. Pokušaj ponovo; ako se ponovi, javi nam.');
    } finally { setBusy(false); }
  };
  const appliances = APPLIANCES.flatMap(([kind, rows]) => project.elements.filter(e => e.kind === kind).flatMap(rows));
  const hwRows: [string, string][] = [
    ...hardwareRows(hw),
    ['Zidna lajsna za radnu ploču + završeci', `${decimal(acc.wallStripMeters, 1)} m`],
    ['Spojnica radne ploče, silikon', `${acc.worktopConnectors} + ${acc.siliconeTubes}`],
    ...fitMaterials(project, wallFit(project)), // uneven walls: what the fitter's chosen solutions need (Prostor → Montaža)
  ];

  return (
    <div className={APP}>
      <Header units />
      <main className="mx-auto box-border flex w-full max-w-[1360px] flex-col gap-5 p-6">
        <Locked feature="cutlist" className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <h1 className="m-0 text-3xl font-semibold">Krojna lista projekta</h1>
            <p className="mt-1 mb-0 text-muted-foreground">{project.elements.length} elemenata · {pieces} {partsWord(pieces)} · sve mere u {unit === 'mm' ? 'milimetrima' : 'centimetrima'} (gotove mere, sa kantom)</p>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {/* Step Krojna lista: checked by the user (like "Pregledano" on Nacrti, user 2026-11-22); sending marks "Poslata pilani". */}
            {project.marks?.cutListSent && <Badge role="status" variant="ok" className="h-9 px-3 text-sm"><Check />Poslata pilani</Badge>}
            <Button variant="outline" onClick={() => setView(view === 'material' ? 'element' : 'material')}>Grupiši: po {view === 'material' ? 'materijalu' : 'elementu'}</Button>
            {/* span: a disabled button gets no pointer events, the tooltip needs them */}
            <Tooltip><TooltipTrigger asChild><span tabIndex={0}><Button variant="outline" disabled>Optimizacija krojenja</Button></span></TooltipTrigger><TooltipContent>Uskoro</TooltipContent></Tooltip>
            <Button asChild><Link to="/poredjenje" className="no-underline">Uporedi cene pilana</Link></Button>
          </div>
        </div>

        <section className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3.5" aria-label="Zbir">
          {slots.filter(([, slot]) => slot !== 'drawerBottom').map(([id, slot]) => {
            const s = sheets.find(x => x.materialId === id)!;
            const sheet = project.materials[id]?.sheet;
            return (
              <div key={id} className={CARD}>
                <div className={CARD_T}>{title(id)}</div>
                <div className={CARD_V}>{s.sheets} {sheetsWord(s.sheets)}</div>
                <div className={CARD_T}>{sheet ? `${sheet.l} × ${sheet.w} · ` : ''}{decimal(s.areaM2)} m² delova{decorCount > 1 && slot === 'front' && frontBand(id) ? ` · kant ${decimal(project.rules.frontEdge.thickness)}: ${frontBand(id)!.orderMeters} m` : ''}</div>
                {decorCount > 1 && slot === 'front' && <div className="text-[13px] text-accent-ink">{frontGroups(id)}</div>}
              </div>
            );
          })}
          <div className={CARD}>
            <div className={CARD_T}>Radna ploča {dims.worktopThickness} mm</div>
            <div className={CARD_V}>{tops.length} kom</div>
            <div className={CARD_T}>{f(tops.reduce((s, t) => s + t.length, 0))} × {f(dims.worktopDepth)}{tops.some(t => t.note) ? ' · ugaoni spoj' : ''}</div>
          </div>
          {/* worktop on the wall: its own board (zidna obloga), counted in whole boards like the quote */}
          {panels.length > 0 && <div className={CARD}>
            <div className={CARD_T}>Radne ploče (zid) {panels[0].thickness} mm · dekor radne ploče</div>
            <div className={CARD_V}>{panelBoards(panels)} {sheetsWord(panelBoards(panels))}</div>
            <div className={CARD_T}>{WALL_BOARD.l} × {WALL_BOARD.w} · {panels.length} kom: {panels.map(z => `${f(z.length)} × ${f(z.height)}`).join(', ')}</div>
          </div>}
          {plinth.length > 0 && <div className={CARD}>
            <div className={CARD_T}>Sokla {f(plinth[0].width)} · iz ploče, u krojnoj listi</div>
            <div className={CARD_V}>{plinth.length} kom</div>
            <div className={CARD_T}>{decimal(acc.plinthMeters, 2)} m · ugao knap</div>
            {/* user 2026-11-24: one strip per run or one under every unit, chosen when the kitchen is finished */}
            <SegmentedControl label="Sokla: jedna letva po nizu ili posebno ispod svakog elementa" variant="outline" size="sm" className="mt-2" itemClass="px-2.5"
              value={project.plinth ?? 'run'} onChange={m => change(p => ({ ...p, plinth: m }))} options={[['run', 'Po nizu'], ['unit', 'Po elementu']] as const} />
          </div>}
          <div className={CARD}>
            <div className={CARD_T}>Kant{oneType && edges.length && bandType(edges[0]) ? ` ${bandType(edges[0])}` : ''} ukupno (+{Math.round(project.rules.edgeExtra * 100)}%)</div>
            <div className={CARD_V}>{edges.reduce((s, e) => s + e.orderMeters, 0)} m</div>
            <div className={CARD_T}>{edgeSummary}</div>
          </div>
        </section>

        <section className={BOX} aria-label="Spisak delova">
          <div className={BOX_HEAD}>
            <h2 className={H2}>Delovi za sečenje i kantovanje<Tip k="cutList.parts" /></h2>
            <span className={BOX_SUB}>D = duža ivica, K = kraća ivica{view === 'material' ? ' · istovetni delovi su spojeni' : ''}</span>
            {deleted > 0 && <Button variant="outline" size="sm" className="ml-auto" onClick={bringBack}>Vrati obrisane redove ({deleted})</Button>}
          </div>
          {groups.map(g => (
            <div key={g.title} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline gap-2.5 pt-2"><h3 className="m-0 text-base font-semibold">{g.title}</h3><span className="text-sm text-muted-foreground">{g.rows.reduce((s, r) => s + r.qty, 0)} kom</span></div>
              <div className="rounded-lg border">
                <Table className="min-w-[760px]">
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead scope="col" style={{ width: '26%' }}>Deo</TableHead>
                      <TableHead scope="col" style={{ width: '24%' }}>{view === 'material' ? 'Elementi' : 'Poz.'}</TableHead>
                      <TableHead scope="col" className="text-right">Kom</TableHead>
                      <TableHead scope="col" className="text-right"><span className="inline-flex items-center">Dužina<Tip k="element.length" /></span></TableHead>
                      <TableHead scope="col" className="text-right">Širina</TableHead>
                      <TableHead scope="col"><span className="inline-flex items-center">Kant<Tip k="cutList.edge" /></span></TableHead>
                      <TableHead scope="col" className="w-10"><span className="sr-only">Obriši</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {g.rows.map(r => (
                      <TableRow key={r.key}>
                        <TableCell className="whitespace-normal">{r.lCut && r.note ? <LName name={r.name.replace(` (${r.note})`, '')} note={r.note} /> : r.name}</TableCell>
                        <TableCell className="font-mono whitespace-normal text-muted-foreground">{r.who}</TableCell>
                        <TableCell className="text-right font-mono">{r.qty}</TableCell>
                        <TableCell className="text-right font-mono">{f(r.length)}</TableCell>
                        <TableCell className="text-right font-mono">{f(r.width)}</TableCell>
                        <TableCell className="font-mono">{edgeCode(r.edges, project.rules, r.lCut)}</TableCell>
                        <TableCell className="py-0">
                          {/* plinth follows the Sokla setting, it is not deleted line by line */}
                          {!r.positions.every(x => /^S\d/.test(x)) && <Button variant="ghost" size="icon-sm" aria-label={`Obriši red ${r.name}`} title="Obriši red" onClick={() => setAsked(r)}><Trash2 /></Button>}
                        </TableCell>
                      </TableRow>
                    ))}
                    {(g.material || g.title === 'Dodato ručno') && <AddRow key={`${g.title}-${project.extraParts?.length ?? 0}`} unit={unit} edge={edgeFor}
                      materials={g.material ? [[g.material, matName(g.material)]] : slots.map(([id]) => [id, matName(id)])} onAdd={addRow} />}
                  </TableBody>
                </Table>
              </div>
            </div>
          ))}
        </section>

        <div className="flex flex-wrap gap-5">
          <section className={cn(BOX, 'flex-[1_1_400px] gap-1.5')} aria-label="Okov i repro materijal">
            <h2 className={cn(H2, 'mb-1.5')}>Okov i repro materijal<Tip k="cutList.hardware" /></h2>
            {hwRows.map(([a, b], i) => <div key={a} className={cn(LINE, i === hwRows.length - 1 && 'border-b-0')}><span>{a}</span><span className="font-mono">{b}</span></div>)}
          </section>
          <section className={cn(BOX, 'flex-[1_1_340px] gap-1.5')} aria-label="Tehnika i niše">
            <h2 className={cn(H2, 'mb-1.5')}>Tehnika (aparati) i niše</h2>
            {[...appliances, ['Slavina, aspirator', 'po izboru kupca'] as [string, string]].map(([a, b], i, all) => <div key={a} className={cn(LINE, i === all.length - 1 && 'border-b-0')}><span>{a}</span><span className="font-mono">{b}</span></div>)}
            <p className={NOTE}>Mere niša i izreza se uzimaju iz kataloga aparata; app ih proverava u odnosu na element.</p>
          </section>
        </div>

        <div className="flex flex-wrap gap-5">
          <section className={cn(BOX, 'flex-[1_1_420px] gap-2.5')} aria-label="Raspored na ploči">
            <div className={BOX_HEAD}>
              <h2 className={H2}>Raspored krojenja<Tip k="cutList.layout" /></h2>
              {carcassId && <span className={BOX_SUB}>{matName(carcassId)} · ploča 1 od {cut?.sheets.length} · rez 4 mm</span>}
            </div>
            {layout && carcassSheet && <SheetLayout size={carcassSheet} sheet={layout} />}
            {layout && <div className="flex flex-wrap gap-5 text-sm text-muted-foreground"><span>Iskorišćenje ploče: {layout.utilization}%</span><span>Ostatak za magacin: {layout.remnants} {layout.remnants === 1 ? 'komad' : 'komada'} ≥ 300 mm</span></div>}
          </section>

          <section className="box-content flex min-w-0 flex-[1_1_420px] flex-col gap-4 rounded-xl bg-dark p-6 text-background shadow-sm" aria-label="Slanje">
            <h2 className={H2}>Pošalji narudžbinu<Tip k="cutList.send" /></h2>
                  <label className="flex flex-col gap-2 text-sm font-medium text-on-dark-muted">Pilana / stovarište
              <Select value={shop?.id ?? ''} onValueChange={v => (v === 'new' ? navigate('/admin/katalog/dobavljaci') : setShopId(v))}>
                <SelectTrigger aria-label="Pilana / stovarište" className="w-full border-muted-foreground bg-dark-2 font-normal text-white [&_svg]:text-white"><SelectValue placeholder="Još nema dobavljača" /></SelectTrigger>
                <SelectContent>{shops.map(x => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}<SelectItem value="new">Dodaj novog dobavljača…</SelectItem></SelectContent>
              </Select>
            </label>
            <p className="m-0 -mt-1 text-[12.5px] text-[#BDB6AA]">U fajlovima i porukama pilani: <strong className="font-mono font-semibold text-white">{ref}</strong> — bez imena kupca.</p>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-on-dark-muted">Šta šaljem</span>
              <div className="flex items-start gap-2.5 rounded-lg border border-solid border-[#3A4A40] bg-dark-2 px-3 py-2.5" aria-label="Šta šaljem">
                <div className="flex min-w-0 flex-1 flex-col gap-[3px]"><span className="text-sm text-white">{summary.main}</span><span className="text-[12.5px] text-[#BDB6AA]">{summary.sub}</span></div>
                <Button variant="outline" className="flex-none border-muted-foreground bg-transparent text-background hover:bg-dark hover:text-background" onClick={() => setExportOpen(true)}><SlidersHorizontal />Podesi izvoz…</Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="lg" className={SEND_MAIN} disabled={busy} onClick={() => deliver('mail')}>Pošalji e-poštom</Button>
              <Button size="lg" variant="outline" className={SEND} disabled={busy} onClick={() => deliver('chat')}>Viber / WhatsApp</Button>
              <Button size="lg" variant="outline" className={SEND} disabled={busy} onClick={() => deliver('download')}>Preuzmi PDF / Excel</Button>
            </div>
            {ready && <Button size="lg" className={SEND_MAIN} onClick={() => void retry()}>Fajlovi su spremni — pošalji</Button>}
            {note && <p className={cn(NOTE, 'text-on-dark-muted')} role="status">{note}</p>}
            {sendMsg && <p className={cn(NOTE, 'text-on-dark-muted')} role="status">{sendMsg}</p>}
          </section>
        </div>
        </Locked>
      </main>
      <ExportSettingsDialog project={project} boards={boards} open={exportOpen} onOpenChange={setExportOpen} onSave={x => change(q => ({ ...q, exportSettings: x }))} />
      <AlertDialog open={!!asked} onOpenChange={o => { if (!o) setAsked(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Obrisati red iz krojne liste?</AlertDialogTitle>
            <AlertDialogDescription>
              „{asked?.name}“ · {asked?.qty} kom · {asked && `${f(asked.length)} × ${f(asked.width)}`}{asked && asked.positions.length > 1 ? ` · iz elemenata ${asked.who}` : ''}.
              Neće ići pilani, a ploče i cena se preračunavaju. {asked?.positions.every(x => /^R\d/.test(x)) ? 'Ručno dodat deo se briše.' : 'Red se vraća sa „Vrati obrisane redove“.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Otkaži</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { if (asked) removeRow(asked); setAsked(null); }}>Obriši red</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3.5 rounded-lg bg-[#1F2B24] py-2.5 pr-3 pl-4 text-[14px] text-white shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
          {toast.text}
          <Button variant="link" className="h-auto p-0 font-semibold text-[#8CC5A2]" onClick={() => { toast.undo(); setToast(null); }}>Poništi</Button>
          <Button variant="ghost" size="icon-xs" aria-label="Zatvori" className="text-[#BDB6AA] hover:bg-[#2A3A31] hover:text-white" onClick={() => setToast(null)}><X /></Button>
        </div>
      )}
    </div>
  );
}

/** One cutting sheet as the optimizer laid it out (cutSheets), drawn 280 px wide; also the site assets' nesting pictures. */
export function SheetLayout({ size, sheet }: { size: { l: number; w: number }; sheet: CutSheet }) {
  const k = 280 / size.l;
  return (
    <svg viewBox={`0 0 300 ${Math.ceil(size.w * k) + 12}`} role="img" aria-label={`Raspored delova na ploči ${size.l} × ${size.w}`} className="h-auto w-full font-mono">
      <rect x="10" y="6" width="280" height={size.w * k} fill="#F3F1EC" stroke="#1C1B19" />
      {sheet.pieces.map((p, i) => (
        <g key={i}>
          <rect x={10 + p.x * k} y={6 + p.y * k} width={p.l * k} height={p.w * k} strokeWidth="0.6" stroke="#1C1B19"
            fill={p.w <= 100 ? '#D6BE98' : p.name === 'Stranica' ? '#EADBC4' : '#E0CCAD'} />
          {p.l * k >= 60 && p.w * k >= 30 && <text x={10 + (p.x + p.l / 2) * k} y={6 + (p.y + p.w / 2) * k + 2.5} textAnchor="middle" fontSize="7">{p.l}×{p.w}</text>}
        </g>
      ))}
    </svg>
  );
}

/** Delete cut-list lines by position: "R2" = a line added by hand, "D4-5" = a computed line (its element's override qty 0). */
export function removeLines(q: Project, positions: string[], parts: Part[]): Project {
  const extra = new Set(positions.filter(x => /^R\d/.test(x)).map(x => +x.slice(1) - 1));
  const lines = parts.filter(x => positions.includes(x.pos) && !/^[RS]\d/.test(x.pos));
  return {
    ...q,
    ...(extra.size && { extraParts: (q.extraParts ?? []).filter((_, i) => !extra.has(i)) }),
    elements: q.elements.map(e => {
      const mine = lines.filter(x => x.elementId === e.id);
      if (!mine.length) return e;
      const at = (pos: string) => pos.split('-').pop()!;
      const rest = (e.overrides ?? []).filter(o => !mine.some(x => at(x.pos) === at(o.pos)));
      return { ...e, overrides: [...rest, ...mine.map(x => ({ pos: at(x.pos), name: x.name, qty: 0 }))] };
    }),
  };
}

const EDGES: [string, (t: number) => Part['edges']][] = [
  ['—', () => ({ L1: 0, L2: 0, W1: 0, W2: 0 })], ['1D', t => ({ L1: t, L2: 0, W1: 0, W2: 0 })], ['2D', t => ({ L1: t, L2: t, W1: 0, W2: 0 })],
  ['1K', t => ({ L1: 0, L2: 0, W1: t, W2: 0 })], ['2K', t => ({ L1: 0, L2: 0, W1: t, W2: t })], ['1D 1K', t => ({ L1: t, L2: 0, W1: t, W2: 0 })],
  ['2D 1K', t => ({ L1: t, L2: t, W1: t, W2: 0 })], ['1D 2K', t => ({ L1: t, L2: 0, W1: t, W2: t })], ['2D 2K', t => ({ L1: t, L2: t, W1: t, W2: t })],
];

/** The open line at the bottom of a cut-list table: type a part in and add it (Enter or +). */
function AddRow({ unit, materials, edge, onAdd }: { unit: Project['unit']; materials: [string, string][]; edge: (m: string) => number; onAdd: (x: ExtraPart) => void }) {
  const [v, setV] = useState({ name: '', qty: '1', length: '', width: '', edges: '—', material: materials[0]?.[0] ?? '' });
  if (!materials.length) return null;
  const length = parseLength(v.length, unit), width = parseLength(v.width, unit), qty = Math.round(Number(v.qty));
  const ok = !!length && length > 0 && !!width && width > 0 && qty > 0 && !!v.material;
  const add = () => ok && onAdd({ name: v.name.trim() || 'Deo', materialId: v.material, qty, length, width,
    edges: EDGES.find(([k]) => k === v.edges)![1](edge(v.material)) });
  const cell = 'h-8 font-mono';
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <TableRow className="bg-muted/30 hover:bg-muted/30" onKeyDown={e => { if (e.key === 'Enter') add(); }}>
      <TableCell className="py-1.5"><Input aria-label="Novi deo: naziv" placeholder="Novi deo…" value={v.name} onChange={set('name')} className="h-8" /></TableCell>
      <TableCell className="py-1.5">
        {materials.length > 1
          ? <Select value={v.material} onValueChange={m => setV({ ...v, material: m })}><SelectTrigger size="sm" aria-label="Novi deo: materijal" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{materials.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectContent></Select>
          : <span className="text-sm text-muted-foreground">dodato ručno</span>}
      </TableCell>
      <TableCell className="py-1.5"><Input aria-label="Novi deo: komada" inputMode="numeric" value={v.qty} onChange={set('qty')} className={cn(cell, 'w-14 text-right ml-auto')} /></TableCell>
      <TableCell className="py-1.5"><Input aria-label={`Novi deo: dužina (${unit})`} inputMode="decimal" placeholder={unit} value={v.length} onChange={set('length')} className={cn(cell, 'w-20 text-right ml-auto')} /></TableCell>
      <TableCell className="py-1.5"><Input aria-label={`Novi deo: širina (${unit})`} inputMode="decimal" placeholder={unit} value={v.width} onChange={set('width')} className={cn(cell, 'w-20 text-right ml-auto')} /></TableCell>
      <TableCell className="py-1.5">
        <Select value={v.edges} onValueChange={e => setV({ ...v, edges: e })}><SelectTrigger size="sm" aria-label="Novi deo: kant" className="w-24 font-mono"><SelectValue /></SelectTrigger>
          <SelectContent>{EDGES.map(([k]) => <SelectItem key={k} value={k} className="font-mono">{k}</SelectItem>)}</SelectContent></Select>
      </TableCell>
      <TableCell className="py-1.5"><Button size="icon-sm" aria-label="Dodaj deo" title="Dodaj deo (Enter)" disabled={!ok} onClick={add}><Plus /></Button></TableCell>
    </TableRow>
  );
}

/** L piece (Ugaoni L, design UgaoniL): small L mark before the name, the cutout note in brown — one row of full board size. */
function LName({ name, note }: { name: string; note: string }) {
  return (
    <>
      <svg width="14" height="14" viewBox="0 0 14 14" role="img" aria-label="L komad" className="mr-1 inline-block align-[-2px]"><path d="M1 1H13V6H6V13H1Z" fill="#EADBC4" stroke="#1C1B19" strokeWidth="1.2" /></svg>
      {name} <span className="text-[#7A5300]">({note})</span>
    </>
  );
}
