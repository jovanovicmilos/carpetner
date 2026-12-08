// Krojna lista → „Podešavanje izvoza“ (design KrojnaListaIzvoz / KrojnaListaIzvozPrazno, user 2026-12-04): sections, boards and
// part-table columns of the saw-shop files. Nothing applies before Sačuvaj; the choice is stored with the project, the columns
// also for the workshop when „Zapamti kolone…“ is ticked.
import { edgeTotals, EXPORT_DEFAULT, exportParts, generateParts, hardware, PRESETS, sheetEstimate, wallPanels, worktops, type ExportSettings, type Project } from 'engine';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { PART_COLS } from './cutListPdf';
import { SegmentedControl } from './ui';
import { fileSlug, orderRef } from './orderPackage';
import { useWorkshop } from './workshop';

type Sec = 'parts' | 'edge' | 'tops' | 'hw' | 'labels';
const SECS: [Sec, string][] = [['parts', 'Delovi po pločama'], ['edge', 'Kant za naručivanje'], ['tops', 'Radne ploče'], ['hw', 'Okov i repro materijal'], ['labels', 'Nalepnice']];
const COL_NAME: Record<string, string> = { nr: 'Br.', deo: 'Deo', el: 'Elementi', kom: 'Kom', l: 'Dužina', w: 'Širina', kant: 'Kant', boja: 'Boja kanta', cut: 'Za sečenje', nap: 'Napomena' };
const nf = (v: number) => String(v).replace('.', ',');
const sheetsWord = (n: number) => (n === 1 ? 'ploča' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'ploče' : 'ploča');
/** Order metres per band thickness, „0,8: 42 m · 2: 42 m“ (bands of one thickness added up). */
const byThickness = (e: ReturnType<typeof edgeTotals>) => {
  const m = new Map<number, number>();
  for (const x of e) m.set(x.edge.thickness, (m.get(x.edge.thickness) ?? 0) + x.orderMeters);
  return [...m].sort((a, b) => a[0] - b[0]);
};

/** The settings in force: the project's, else the defaults with the workshop's columns. */
export const exportSettingsOf = (project: Project, workshopHideCols: string[]): ExportSettings =>
  project.exportSettings ?? { ...EXPORT_DEFAULT, hideCols: workshopHideCols };

/** The send box line: sections on (with boards), then what is left out. */
export function exportSummary(s: ExportSettings, boards: number) {
  const nb = boards - s.skipBoards.length;
  const main = SECS.filter(([k]) => s[k]).map(([k, t]) => (k === 'parts' ? `Delovi (${nb >= boards ? 'sve ploče' : `${nb} od ${boards} ploče`})` : t)).join(' · ') || 'Ništa nije izabrano';
  const offS = SECS.filter(([k]) => !s[k]).map(([, t]) => t.toLowerCase()), offC = PART_COLS.filter(c => !c.fixed && s.hideCols.includes(c.id)).map(c => COL_NAME[c.id]);
  return { main: s.byElement && s.parts ? `${main} · po elementu` : main, sub: [offS.length ? `bez: ${offS.join(', ')}` : 'sve sekcije', offC.length ? `bez kolone ${offC.join(', ')}` : 'sve kolone'].join(' · ') };
}

export function ExportSettingsDialog({ project, boards, open, onOpenChange, onSave }: {
  project: Project; boards: { id: string; t: string }[]; open: boolean; onOpenChange: (o: boolean) => void; onSave: (s: ExportSettings) => void;
}) {
  const workshop = useWorkshop();
  const [d, setD] = useState<ExportSettings>(() => exportSettingsOf(project, workshop.exportHideCols ?? []));
  const [remember, setRemember] = useState(false);
  useEffect(() => { if (open) { setD(exportSettingsOf(project, workshop.exportHideCols ?? [])); setRemember(false); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = generateParts(project), parts = exportParts(all, d), of = (id: string) => all.filter(p => p.materialId === id);
  const pieces = parts.reduce((a, p) => a + p.qty, 0);
  const sheets = sheetEstimate(parts, project.materials, project.rules).reduce((a, x) => a + x.sheets, 0);
  const edges = byThickness(edgeTotals(parts, project.rules, project.materials));
  const dims = PRESETS[project.presetId === 'none' ? 'workshop' : project.presetId];
  const tops = worktops(project, dims.worktopDepth, dims.worktopThickness), nTops = tops.length + wallPanels(project, dims.worktopThickness, dims.worktopDepth).length;
  const cut = new Set(tops.flatMap(t => t.cutouts.map(c => (c.kind === 'sink' ? 'sudoperu' : 'ploču'))));
  const kept = boards.filter(b => !d.skipBoards.includes(b.id));
  const useBoards = d.parts || d.edge || d.labels, anySec = SECS.some(([k]) => d[k]);
  const err = !anySec ? 'Izaberi bar jednu sekciju.' : useBoards && !kept.length ? 'Izaberi bar jednu ploču ili isključi delove, kant i nalepnice.' : '';

  const slug = fileSlug(orderRef(project)), files: [string, string][] = [];
  if (kept.length && (d.parts || d.edge)) files.push([`krojna-lista-${slug}.pdf`, 'PDF za pilanu'], [`krojna-lista-${slug}.xlsx`, 'Excel']);
  if (kept.length && d.parts) files.push([`krojna-lista-${slug}.csv`, 'program pilane, sve kolone']);
  if (d.tops && nTops) files.push([`radne-ploce-${slug}.pdf`, 'izrezi i mere']);
  if (d.hw && hardware(project).length) files.push([`okov-${slug}.pdf`, 'okovaru']);
  if (d.labels && kept.length) files.push([`nalepnice-${slug}.pdf`, `${pieces} nalepnica`]);
  if (!files.length) files.push(['—', 'ništa nije izabrano']);
  const tot = useBoards && kept.length ? `U fajlovima: ${sheets} ${sheetsWord(sheets)} · ${pieces} delova${d.edge ? ' · kant ' + edges.map(([t, m]) => `${nf(t)}: ${m} m`).join(' · ') : ''}` : '';

  const toggle = (k: Sec) => setD({ ...d, [k]: !d[k] });
  const board = (id: string) => setD({ ...d, skipBoards: d.skipBoards.includes(id) ? d.skipBoards.filter(x => x !== id) : [...d.skipBoards, id] });
  const col = (id: string) => setD({ ...d, hideCols: d.hideCols.includes(id) ? d.hideCols.filter(x => x !== id) : [...d.hideCols, id] });
  const save = () => {
    if (err) return;
    if (remember) workshop.set({ exportHideCols: d.hideCols });
    onSave(d); onOpenChange(false);
  };
  const ROW = 'flex cursor-pointer items-start gap-2.5 py-1.5 font-normal';
  const SUB = 'text-[12.5px] text-muted-foreground';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-12 max-h-[calc(100vh-96px)] translate-y-0 gap-[18px] overflow-y-auto rounded-xl sm:max-w-[760px]">
        <div className="pr-8">
          <DialogTitle className="text-lg font-semibold">Podešavanje izvoza</DialogTitle>
          <DialogDescription className="mt-1 text-sm">Šta ide u fajlove za <strong className="font-mono text-foreground">{orderRef(project)}</strong>. Izbor se čuva uz projekat — sledeće slanje daje iste fajlove.</DialogDescription>
        </div>
        <div className="grid grid-cols-1 items-start gap-6 sm:grid-cols-2">
          <div className="flex flex-col gap-[18px]">
            <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
              <legend className="mb-1.5 text-[13px] font-semibold">Sekcije</legend>
              {SECS.map(([k, t]) => (
                <Label key={k} className={ROW}><Checkbox className="mt-0.5" aria-label={t} checked={d[k]} onCheckedChange={() => toggle(k)} />
                  <span className="flex flex-col gap-px text-sm">{t}<span className={SUB}>{
                    k === 'parts' ? `${pieces} delova · tabele delova, CSV za program pilane`
                      : k === 'edge' ? (edges.length ? `${edges.map(([th, m]) => `${nf(th)} mm ${m} m`).join(' · ')} (izabrane ploče)` : 'nema kanta na izabranim pločama')
                      : k === 'tops' ? (nTops ? `${nTops} ${nTops === 1 ? 'komad' : 'komada'}${cut.size ? ` sa izrezima za ${[...cut].join(' i ')}` : ''}` : 'projekat nema radnih ploča')
                      : k === 'hw' ? 'poseban fajl, ide okovaru' : 'QR po delu, za izabrane ploče'}</span></span>
                </Label>
              ))}
            </fieldset>
            <fieldset className={cn('m-0 flex flex-col gap-0.5 border-0 p-0', !useBoards && 'opacity-50')}>
              <legend className="mb-1.5 flex w-full items-center gap-2.5 text-[13px] font-semibold">Ploče <span className="font-normal text-muted-foreground">{kept.length} od {boards.length}</span><span className="flex-1" />
                <Button variant="link" size="none" className="text-[13px] underline" disabled={!useBoards} onClick={() => setD({ ...d, skipBoards: [] })}>Sve</Button>
                <Button variant="link" size="none" className="text-[13px] underline" disabled={!useBoards} onClick={() => setD({ ...d, skipBoards: boards.map(b => b.id) })}>Nijedna</Button>
              </legend>
              {boards.map(b => {
                const ps = of(b.id), n = sheetEstimate(ps, project.materials, project.rules).reduce((a, x) => a + x.sheets, 0);
                const e = byThickness(edgeTotals(ps, project.rules, project.materials));
                return (
                  <Label key={b.id} className={ROW}><Checkbox className="mt-0.5" aria-label={b.t} disabled={!useBoards} checked={!d.skipBoards.includes(b.id)} onCheckedChange={() => board(b.id)} />
                    <span className="flex flex-1 flex-col gap-px text-sm">{b.t}<span className={SUB}>{n} {sheetsWord(n)} · {ps.reduce((a, p) => a + p.qty, 0)} delova{e.map(([th, m]) => ` · kant ${nf(th)}: ${m} m`).join('')}</span></span>
                  </Label>
                );
              })}
              <span className="text-xs text-muted-2">Važi za delove, CSV, kant i nalepnice. Radne ploče i okov se biraju gore.</span>
            </fieldset>
          </div>
          <div className="flex flex-col gap-[18px]">
            <fieldset disabled={!d.parts} className={cn('m-0 flex flex-col gap-1.5 border-0 p-0', !d.parts && 'opacity-50')}>
              <legend className="mb-1.5 text-[13px] font-semibold">Delovi u tabeli <span className="font-normal text-muted-foreground">(PDF, Excel i CSV)</span></legend>
              <SegmentedControl label="Delovi u tabeli" variant="outline" size="sm" itemClass="px-2.5" value={d.byElement ? 'element' : 'material'}
                onChange={v => setD({ ...d, byElement: v === 'element' || undefined })} options={[['material', 'Po materijalu'], ['element', 'Po elementu']] as const} />
              <span className={SUB}>{d.byElement ? 'Svaki element posebno, redom D1, D2 …; isti delovi dva elementa su dva reda.' : 'Isti delovi svih elemenata spojeni u jedan red (manje redova).'}</span>
            </fieldset>
            <fieldset className={cn('m-0 flex flex-col border-0 p-0', !d.parts && 'opacity-50')}>
              <legend className="mb-1.5 text-[13px] font-semibold">Kolone u tabeli delova <span className="font-normal text-muted-foreground">(PDF i Excel)</span></legend>
              <div className="grid grid-cols-2 gap-x-3">
                {PART_COLS.map(c => (
                  <Label key={c.id} title={c.fixed ? 'Bez ove kolone pilana ne može da seče' : undefined} className={cn('flex min-h-[34px] cursor-pointer items-center gap-2.5 text-sm font-normal', c.fixed && 'text-muted-foreground')}>
                    <Checkbox aria-label={COL_NAME[c.id]} checked={c.fixed || (c.id === 'el' && !!d.byElement) || !d.hideCols.includes(c.id)} disabled={c.fixed || (c.id === 'el' && !!d.byElement) || !d.parts} onCheckedChange={() => col(c.id)} />
                    {COL_NAME[c.id]}{c.fixed && <span className="text-[11.5px] text-muted-2">uvek</span>}
                  </Label>
                ))}
              </div>
              <p className="mt-1.5 mb-0 text-[12.5px] leading-[1.45] text-muted-foreground">Deo, Kom, Dužina i Širina su uvek tu — bez njih pilana ne može da seče. <strong className="text-foreground">CSV za program pilane</strong> uvek ima sve svoje kolone (program ih traži); ovde se menjaju samo PDF i Excel.</p>
              <Label className="mt-2 flex cursor-pointer items-center gap-2.5 text-[13.5px] font-normal"><Checkbox checked={remember} onCheckedChange={v => setRemember(v === true)} />Zapamti kolone kao podrazumevane za radionicu</Label>
            </fieldset>
            <div className="flex flex-col gap-2 rounded-lg border border-line-soft bg-plan px-3.5 py-3" aria-label="Napravićemo">
              <span className="text-[13px] font-semibold">Napravićemo</span>
              {files.map(([n, t]) => <span key={n} className="flex items-baseline gap-2 text-[13px]"><span className="font-mono break-all">{n}</span><span className="text-xs text-muted-foreground">{t}</span></span>)}
              {tot && <span className="border-0 border-t border-solid border-line-soft pt-2 text-[12.5px] text-accent-ink">{tot}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 border-0 border-t border-solid border-line-soft pt-4">
          <Button variant="ghost" className="text-primary" onClick={() => setD(EXPORT_DEFAULT)}>Vrati podrazumevano</Button>
          <span role="status" className="flex-1 text-right text-[13px] text-destructive">{err}</span>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Otkaži</Button>
          <Button disabled={!!err} onClick={save}>Sačuvaj</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
