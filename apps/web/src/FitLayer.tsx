// Uneven walls in Prostor (design/screens/ProstorZidovi, docs/NERAVNI_ZIDOVI.md §4): numbered places for the fitter on the
// plan, walls ×20, the panel of the picked place (flatness chart + a solution per band, saved in `project.fit`) and the
// "Montaža" group of Provera. The engine decides everything (wallFit / fitPlaces / fitMaterials).
import { interiorSide, SOLUTION_NAME, solutionsFor, wallGeoms, wallPoint, type FitPlace, type FitSolution, type Project, type WallFit } from 'engine';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Tip } from './help';

const ORANGE = '#C2410C';
const f1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
const BAND: Record<string, string> = { base: 'Donji elementi', wall: 'Gornji elementi', tall: 'Visoki elementi' };

/** Where a place's number sits on the plan, and the strip it marks. */
function placeGeo(p: Project, pl: FitPlace, px: number) {
  const geoms = wallGeoms(p.room), g = geoms[pl.wall];
  if (!g) return null;
  const side = interiorSide(geoms, pl.wall), h = g.th / 2;
  if (pl.kind === 'zid') {
    const a = wallPoint(g, pl.from!, h + 4 * px, side), b = wallPoint(g, pl.to!, h + 4 * px, side);
    return { mark: wallPoint(g, (pl.from! + pl.to!) / 2, -(h + 42 * px), side), strip: [a, b] as const };
  }
  if (pl.kind === 'ugao') {
    const c = wallPoint(g, 0, -(h + 42 * px), side);
    return { mark: { x: c.x - g.ux * 42 * px, y: c.y - g.uy * 42 * px }, strip: null };
  }
  return { mark: wallPoint(g, g.inner / 2, h + 900, side), strip: null };
}

/** Strips, numbers and (×20) the measured wall faces, over the plan; same viewBox as the plan. */
export function FitOverlay({ project, places, view, px, ex, picked, onPick }: {
  project: Project; places: FitPlace[]; view: { x: number; y: number; w: number; h: number }; px: number; ex: boolean; picked: number | null; onPick: (n: number) => void;
}) {
  const geoms = wallGeoms(project.room);
  return (
    <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden={!places.length}>
      {ex && project.room.walls.filter(w => w.profile?.length).map(w => {
        const g = geoms[w.id], side = interiorSide(geoms, w.id), h = g.th / 2;
        const line = w.profile!.map((q, i) => { const p = wallPoint(g, q.at, h + q.dev * 20, side); return `${i ? 'L' : 'M'}${p.x} ${p.y}`; }).join('');
        const a = wallPoint(g, 0, h, side), b = wallPoint(g, g.inner, h, side);
        return <g key={w.id}><path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="#8A8378" strokeWidth={px} strokeDasharray={`${4 * px} ${4 * px}`} fill="none" />
          <path d={line} stroke="#1C1B19" strokeWidth={2.4 * px} fill="none" strokeLinejoin="round" /></g>;
      })}
      {places.map(pl => {
        const geo = placeGeo(project, pl, px);
        if (!geo) return null;
        const on = picked === pl.n, r = 13 * px;
        return (
          <g key={pl.n}>
            {geo.strip && <path d={`M${geo.strip[0].x} ${geo.strip[0].y}L${geo.strip[1].x} ${geo.strip[1].y}`} stroke={ORANGE} strokeWidth={(on ? 7 : 5) * px} strokeLinecap="round" opacity={on ? 1 : 0.85} />}
            <g role="button" tabIndex={0} aria-label={`Mesto ${pl.n}: ${pl.title}`} className="pointer-events-auto cursor-pointer outline-none"
              onPointerDown={e => e.stopPropagation()} onClick={() => onPick(pl.n)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(pl.n); } }}>
              <circle cx={geo.mark.x} cy={geo.mark.y} r={r + (on ? 3 * px : 0)} fill={on ? '#FFFFFF' : 'none'} stroke={on ? ORANGE : 'none'} strokeWidth={2 * px} />
              <circle cx={geo.mark.x} cy={geo.mark.y} r={r} fill={on ? '#7C2D0A' : ORANGE} />
              <text x={geo.mark.x} y={geo.mark.y + 4.6 * px} textAnchor="middle" fontSize={13 * px} fontWeight={700} fill="#FFFFFF" fontFamily="'IBM Plex Mono', monospace">{pl.n}</text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Flatness of a wall: the measured face, the units' back line and the gap between them; the picked stretch shaded. */
function Chart({ project, fit, pl }: { project: Project; fit: WallFit; pl: FitPlace }) {
  const w = project.room.walls.find(x => x.id === pl.wall)!, prof = w.profile?.length ? w.profile : [{ at: 0, dev: 0 }, { at: w.length, dev: 0 }];
  const back = Math.max(0, ...fit.runs.filter(r => r.wall === pl.wall).map(r => r.offset));
  const lo = Math.min(0, ...prof.map(q => q.dev)) - 1, hi = Math.max(back, ...prof.map(q => q.dev)) + 1.5;
  const X = (t: number) => 4 + (260 * t) / w.length, Y = (d: number) => 104 - (96 * (d - lo)) / (hi - lo);
  const line = prof.map((q, i) => `${i ? 'L' : 'M'}${X(q.at).toFixed(1)} ${Y(q.dev).toFixed(1)}`).join('');
  const inRun = prof.filter(q => fit.runs.some(r => r.wall === pl.wall && q.at >= r.from && q.at <= r.to));
  const gap = inRun.length ? `M${X(inRun[0].at)} ${Y(back)}${inRun.map(q => `L${X(q.at).toFixed(1)} ${Y(q.dev).toFixed(1)}`).join('')}L${X(inRun[inRun.length - 1].at)} ${Y(back)}Z` : '';
  return (
    <svg viewBox="0 0 268 120" role="img" aria-label={`Profil zida ${w.id}: poleđina elemenata ${f1(back)} mm od prave linije`} className="h-auto w-full rounded-md border border-[#EAE6DE] bg-[#FAF8F4]">
      <rect x={X(pl.from!)} y="0" width={X(pl.to!) - X(pl.from!)} height="104" fill="#FFF1E8" />
      <line x1="4" x2="264" y1={Y(0)} y2={Y(0)} stroke="#BDB6AA" strokeWidth="1" />
      <path d={gap} fill="#E07A45" opacity="0.45" />
      <line x1="4" x2="264" y1={Y(back)} y2={Y(back)} stroke="#6B4A33" strokeWidth="1.4" strokeDasharray="4 3" />
      <path d={line} fill="none" stroke="#1C1B19" strokeWidth="1.8" />
      <text x="262" y={Y(back)} dy="-4" fontSize="9.5" fill="#6B4A33" textAnchor="end" fontFamily="IBM Plex Sans, sans-serif">poleđina elemenata +{f1(back)}</text>
      <text x="6" y={Y(0)} dy="11" fontSize="9.5" fill="#8A8378" fontFamily="IBM Plex Sans, sans-serif">prava linija zida</text>
      <text x="6" y="116" fontSize="9" fill="#8A8378" fontFamily="IBM Plex Mono, monospace">0</text>
      <text x="262" y="116" fontSize="9" fill="#8A8378" textAnchor="end" fontFamily="IBM Plex Mono, monospace">{w.length}</text>
    </svg>
  );
}

/** The picked place: what, where, and the fitter's choice per band. */
export function FitPanel({ project, fit, pl, onChoose, onClose }: {
  project: Project; fit: WallFit; pl: FitPlace; onChoose: (key: string, s: FitSolution) => void; onClose: () => void;
}) {
  const corner = pl.kind === 'ugao' ? fit.corners.find(c => c.between.join() === pl.between!.join()) : undefined;
  const back = Math.max(0, ...fit.runs.filter(r => r.wall === pl.wall).map(r => r.offset));
  return (
    <aside aria-label="Izabrano mesto za montažu" data-pop="fit"
      className="absolute top-[56px] right-2 z-[29] box-border flex max-h-[calc(100%-124px)] w-[304px] flex-col gap-3 overflow-y-auto rounded-[10px] bg-white px-4 pt-3.5 pb-4 shadow-[0_4px_14px_rgba(28,27,25,.10)]">
      <div className="flex items-start gap-2.5">
        <span className="size-[26px] flex-none rounded-full bg-[#C2410C] text-center font-mono text-[13px] leading-[26px] font-bold text-white">{pl.n}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5"><span className="text-[12px] tracking-[.04em] text-muted-foreground uppercase">Montaža</span>
          <strong className="text-[15px] font-semibold">{pl.title}</strong><span className="text-[13px] text-muted-foreground">{pl.sub}</span></div>
        <Button variant="ghost" size="icon-sm" aria-label="Zatvori panel" onClick={onClose}><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></Button>
      </div>
      {pl.kind === 'zid' && <>
        <div className="flex flex-col gap-1.5"><span className="flex items-center text-[13px] font-medium">Ravnost zida {pl.wall}<Tip k="fit.chart" /></span><Chart project={project} fit={fit} pl={pl} /></div>
        <p className="m-0 text-[13px] leading-[1.45] text-ink-2">Elementi stoje na najisturenijem mestu zida (poleđina {f1(back)} mm od prave linije). Gde je zid dalje, ostaje zazor — Kroj predlaže rešenje po veličini zazora, ti biraš.</p>
        {pl.items.map(i => (
          <label key={i.key} className="flex flex-col gap-2 text-[14px] font-medium">
            <span>{BAND[i.band]} · zazor do {f1(i.gap)} mm</span>
            <Select value={i.chosen ?? 'nista'} onValueChange={v => onChoose(i.key, v as FitSolution)}>
              <SelectTrigger className="w-full" aria-label={`Rešenje: ${BAND[i.band]}`}><SelectValue /></SelectTrigger>
              <SelectContent>{solutionsFor(i.band, i.suggested).map(s => <SelectItem key={s} value={s}>{SOLUTION_NAME[s]}</SelectItem>)}</SelectContent>
            </Select>
            <span className="text-[12.5px] leading-[1.2] font-normal text-muted-foreground">Predlog: {i.suggested ? SOLUTION_NAME[i.suggested].toLowerCase() : 'ništa'} · možeš izabrati drugo</span>
          </label>
        ))}
      </>}
      {pl.kind !== 'zid' && <>
        <p className="m-0 text-[13px] leading-[1.45] text-ink-2">{corner?.solution ?? pl.sub}</p>
        <div className="flex flex-wrap gap-1">{pl.chips.map(c => <span key={c} className="rounded-full bg-[#FBE3D3] px-2 py-px text-[12px] font-medium text-[#7C2D0A]">{c}</span>)}</div>
      </>}
    </aside>
  );
}

/** Provera → "Montaža": the places (click = show on the plan) and what they need. */
export function FitCheck({ places, materials, picked, onPick, onPdf }: { places: FitPlace[]; materials: [string, string][]; picked: number | null; onPick: (n: number) => void; onPdf: () => void }) {
  if (!places.length) return null;
  return (
    <section aria-label="Montaža" className="flex flex-col gap-1.5">
      <h4 className="m-0 text-[12px] font-semibold tracking-[.04em] text-muted-foreground uppercase">Montaža · {places.length} {places.length === 1 ? 'mesto' : 'mesta'}</h4>
      {places.map(pl => (
        <Button key={pl.n} variant={null} size="none" aria-pressed={picked === pl.n} onClick={() => onPick(pl.n)}
          className="items-start justify-start gap-2.5 rounded-lg border border-transparent p-2 text-left font-normal whitespace-normal aria-pressed:border-[#F0B08C] aria-pressed:bg-[#FFF7F1]">
          <span className="size-[22px] flex-none rounded-full bg-[#C2410C] text-center font-mono text-[12px] leading-[22px] font-bold text-white">{pl.n}</span>
          <span className="flex min-w-0 flex-col gap-[3px]"><strong className="text-[13.5px] font-semibold">{pl.title}</strong><span className="text-[12.5px] text-muted-foreground">{pl.sub}</span>
            <span className="flex flex-wrap gap-1">{pl.chips.map(c => <span key={c} className="rounded-full bg-[#FBE3D3] px-2 py-px text-[12px] font-medium text-[#7C2D0A]">{c}</span>)}</span></span>
        </Button>
      ))}
      {materials.length > 0 && (
        <div className="mt-1 flex flex-col gap-1 border-t pt-2">
          <span className="text-[12px] font-semibold tracking-[.04em] text-muted-foreground uppercase">Za montažu · ide u repro materijal</span>
          {materials.map(([t, q]) => <div key={t} className="flex gap-2.5 text-[13px]"><span className="flex-1">{t}</span><span className="text-right font-mono text-[12.5px] text-ink-2">{q}</span></div>)}
        </div>
      )}
      <Button variant="outline" size="sm" className="self-start" onClick={onPdf}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>Montažni list (PDF)
      </Button>
    </section>
  );
}
