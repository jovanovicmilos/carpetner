// Saw-shop comparison (design/screens/Poredjenje.html), a sub-screen of Krojna lista.
// Firms come from suppliers.ts (the design's examples + firms added with their price list). Inquiries and split orders
// send the cut-list package (orderPackage.ts) through the share sheet, or download + e-mail on a computer.
import { compareSuppliers, cuttingMeters, edgeTotals, EXPORT_DEFAULT, generateParts, importPrices, PRESETS, sheetEstimate, worktops, type ExportSettings, type Project, type Supplier } from 'engine';
import { useMemo, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { AlertTriangle, ArrowLeft, FileSpreadsheet, Plus, Printer, Send, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FIELD } from './fields';
import { Locked } from './locks';
import { AdminLayout } from './AppShell';
import { Tip } from './help';
import { pricedProject } from './prices';
import { compareSuppliers as catalogCompare, useCatalog, useEffectivePrices, useWorkshopCatalog } from './catalogData';
import { useProject } from './store';
import { fileSlug, orderFiles, orderRef } from './orderPackage';
import { readSheetRows } from './sheetFile';
import { downloadFiles, useShare } from './share';
import { supplierPrices, useSuppliers } from './suppliers';

const rsd = (p: number) => Math.round(p / 100).toLocaleString('sr-Latn');
const partsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'deo' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'dela' : 'delova');

// Layout classes; controls are stock shadcn (docs/SHADCN_EVERYWHERE.md).
const TH = 'text-right';
const TD = 'text-right font-mono';
const FIRST = 'pl-0 text-left font-sans whitespace-normal';
const CHEAP = 'bg-ok-soft font-semibold text-ok';
const SPLIT_P = 'm-0 leading-normal text-on-dark-muted';
// main actions on the dark "Najbolja kombinacija" card
const ONDARK = 'h-auto min-h-10 justify-start whitespace-normal bg-accent-on-dark py-2 text-left text-foreground hover:bg-accent-on-dark/90';
const NOTE = 'border bg-card';

export function Compare() {
  const stored = useProject(s => s.project);
  const settings = useEffectivePrices();
  const [off, setOff] = useState<Record<string, boolean>>({});
  const { list: oldList, save, remove } = useSuppliers();
  // A workshop whose price list is in the catalogue compares the suppliers of Katalog i cene (step 5b); else the old list.
  const catItems = useWorkshopCatalog(), catSuppliers = useCatalog(s => s.suppliers), migrated = useCatalog(s => s.migrated);
  const fromCatalog = migrated && catSuppliers.some(s => !s.archived);
  const suppliers = useMemo(() => (fromCatalog ? catalogCompare(catItems, catSuppliers) : oldList), [fromCatalog, catItems, catSuppliers, oldList]);
  const [adding, setAdding] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const { share, ready, retry, note } = useShare();
  if (!stored) return <Navigate to="/brzi-start" replace />;
  const project = pricedProject(stored, settings);
  const dims = PRESETS[project.presetId === 'none' ? 'workshop' : project.presetId];
  const parts = generateParts(project);
  const pieces = parts.reduce((s, p) => s + p.qty, 0);
  const edgeM = edgeTotals(parts, project.rules, project.materials).reduce((s, e) => s + e.orderMeters, 0);
  const sheets = sheetEstimate(parts, project.materials, project.rules).reduce((s, x) => s + x.sheets, 0);
  const tops = worktops(project, dims.worktopDepth).length;
  const shown = suppliers.filter(s => !off[s.id]);
  const c = compareSuppliers(project, shown, dims.worktopDepth);
  const labels = [`Ploče (${sheets} kom)`, `Radne ploče (${tops} kom)`, `Sečenje (${cuttingMeters(project)} m)`, `Kantovanje (${edgeM} m)`, 'Dostava'];
  const missingName = (m: string) => (m === 'worktop' ? 'radna ploča' : m === 'cutting' ? 'sečenje' : m === 'delivery' ? 'dostava (računa se 0)'
    : m.startsWith('edge ') ? `kant ${m.slice(5).replace('.', ',')}` : project.materials[m]?.name ?? m);
  const incomplete = (q: (typeof c.quotes)[number]) => q.missing.some(m => m !== 'delivery');
  /** Table row i (ploče, radne ploče, sečenje, kantovanje, dostava) has no price at this firm. */
  const lacks = (q: (typeof c.quotes)[number], i: number) => q.missing.some(m =>
    i === 0 ? !!project.materials[m] : i === 1 ? m === 'worktop' : i === 2 ? m === 'cutting' : i === 3 ? m.startsWith('edge ') : false);
  const notes = shown.flatMap(s => (s.prices ? s.substitutes ?? [] : []).filter(x => parts.some(p => p.materialId === x.materialId)).map(x => x.note));
  // a missing price is a warning, at the top (user 2026-11-26: "upozorenje, a ne zeleno obaveštenje, istaknuto na vrhu")
  const missing = c.quotes.filter(q => q.missing.length).map(q => `${q.supplier.name}: nema cene za ${q.missing.map(missingName).join(', ')}${incomplete(q) ? ' — ne ulazi u poređenje dok se ne dopuni.' : '.'}`);

  /** Sends a package to firms: share sheet with the files, else download + e-mail with the firms' addresses. */
  const sendTo = async (to: Supplier[], what: Partial<ExportSettings>, subject: string, body: string, base: string) => {
    setBusy(true); setMsg(null);
    try {
      const files = await orderFiles(project, { ...EXPORT_DEFAULT, ...what }, base, to.length === 1 ? to[0].name : undefined);
      if (await share({ files, title: subject, text: body })) return;
      downloadFiles(files);
      const mails = to.map(s => s.email).filter(Boolean).join(',');
      window.location.href = `mailto:${mails}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body + '\n\n(Fajlovi su preuzeti — priložite ih.)')}`;
    } catch (e) {
      console.error(e);
      setMsg('Fajlovi nisu napravljeni. Pokušaj ponovo; ako se ponovi, javi nam.');
    } finally { setBusy(false); }
  };
  const ref = orderRef(project), base = fileSlug(ref); // no customer data for the saw shops
  const inquiry = () => sendTo(shown, { hw: false }, `Upit za cenu — ${ref}`,
    `Poštovani,\n\nmolim ponudu za sečenje i kantovanje po priloženoj krojnoj listi (${pieces} ${partsWord(pieces)}, ${sheets} ploča, ${edgeM} m kanta${tops ? `, ${tops} radne ploče` : ''}) i rok isporuke.\nCSV je za vaš program, PDF za pregled.\n\nHvala`, `upit-${base}`);

  const exportXlsx = async () => {
    const XLSX = await import('xlsx');
    const rows = [['Stavka', ...c.quotes.map(q => q.supplier.name)],
      ...labels.map((l, i) => [l, ...c.quotes.map(q => (q.lines ? q.lines[i] / 100 : '—'))]),
      ['Rok isporuke', ...c.quotes.map(q => (q.supplier.leadDays === null ? '—' : `${q.supplier.leadDays} dana`))],
      ['Ukupno', ...c.quotes.map(q => (q.total === null ? '—' : q.total / 100))]];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Poređenje');
    XLSX.writeFile(wb, 'poredjenje-pilana.xlsx');
  };

  return (
    <AdminLayout current="Dobavljači">
      <div className="flex w-full max-w-[1360px] flex-col gap-5">
        <Locked feature="pilana" className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Link to="/krojna-lista" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'mb-3 text-foreground no-underline')}><ArrowLeft aria-hidden="true" />Krojna lista</Link>
            <h1 className="m-0 flex items-center text-3xl font-semibold">Gde je najbolja ponuda?<Tip k="compare.title" align="right" /></h1>
            <p className="mt-1 mb-0 text-muted-foreground">Ista krojna lista ({pieces} {partsWord(pieces)}, {edgeM} m kanta, {tops} radne ploče) obračunata po cenovniku svake firme · RSD bez PDV-a · primer cena</p>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportXlsx}><FileSpreadsheet />Izvezi poređenje (Excel)</Button>
            <Button variant="outline" onClick={() => window.print()}><Printer />PDF</Button>
            <Button disabled={busy || !shown.length} onClick={inquiry}><Send />Pošalji upit izabranima</Button>
          </div>
        </div>
        {missing.map(n => (
          <Alert key={n} role="alert" className="border-warn-line bg-warn-soft text-warn-ink"><AlertTriangle aria-hidden="true" /><AlertDescription className="text-warn-ink">{n}</AlertDescription></Alert>
        ))}
        <fieldset className="m-0 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border bg-card px-5 py-4 shadow-sm">
          <legend className="flex items-center px-1.5 text-sm font-medium">Firme u poređenju<Tip k="compare.firms" align="right" /></legend>
          {suppliers.map(s => (
            <span key={s.id} className="inline-flex items-center gap-1">
              <Label className="cursor-pointer font-normal"><Checkbox checked={!off[s.id]} onCheckedChange={() => setOff({ ...off, [s.id]: !off[s.id] })} />{s.name}</Label>
              {!fromCatalog && <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label={`Ukloni ${s.name}`} onClick={() => remove(s.id)}><X /></Button></TooltipTrigger><TooltipContent>Ukloni iz poređenja</TooltipContent></Tooltip>}
            </span>
          ))}
          {fromCatalog ? <Button asChild variant="outline" className="ml-auto border-dashed"><Link to="/admin/katalog/dobavljaci"><Plus />Dobavljači i njihove cene</Link></Button>
            : !adding && <Button variant="outline" className="ml-auto border-dashed" onClick={() => setAdding(true)}><Plus />Dodaj firmu i cenovnik</Button>}
        </fieldset>
        {adding && <AddFirm project={project} taken={suppliers.map(s => s.id)} onCancel={() => setAdding(false)}
          onSave={(s, unknown) => { save(s); setAdding(false); setMsg(unknown.length ? `${s.name} je dodata. Nije prepoznato u cenovniku (${unknown.length}): ${unknown.slice(0, 6).join('; ')}${unknown.length > 6 ? '…' : ''}` : `${s.name} je dodata.`); }} />}
        {ready && <Button className="self-start" onClick={() => void retry()}>Fajlovi su spremni — pošalji</Button>}
        {note && <Alert role="status" className={NOTE}><AlertDescription className="text-foreground">{note}</AlertDescription></Alert>}
        {msg && <Alert role="status" className={NOTE}><AlertDescription className="text-foreground">{msg}</AlertDescription></Alert>}
        <section aria-label="Tabela poređenja" className="rounded-xl border bg-card px-6 pt-2 pb-5 shadow-sm">
          <Table className="min-w-[760px]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-auto py-3.5 pl-0 text-muted-foreground">Stavka</TableHead>
                {c.quotes.map(q => (
                  <TableHead key={q.supplier.id} className={cn(TH, 'h-auto py-3.5', q.total !== null && q.total === c.best && 'text-ok')}>
                    {q.supplier.name}<div className="text-xs font-normal text-muted-foreground">{!q.supplier.prices ? 'čeka odgovor na upit' : incomplete(q) ? 'nepotpun cenovnik' : `cene od ${q.supplier.updated}`}</div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {labels.map((l, i) => {
                const vals = c.quotes.map(q => (q.lines && !lacks(q, i) ? q.lines[i] : null));
                const cmp = c.quotes.map((q, j) => (incomplete(q) ? null : vals[j])); // only complete offers compete for "cheapest"
                const nums = cmp.filter((x): x is number => x !== null), min = Math.min(...nums);
                return (
                  <TableRow key={l}>
                    <TableCell className={FIRST}>{l}</TableCell>
                    {vals.map((x, j) => <TableCell key={j} className={cn(TD, cmp[j] !== null && cmp[j] === min && nums.length > 1 && CHEAP)}>{x === null ? '—' : x === 0 ? 'besplatno' : rsd(x)}</TableCell>)}
                  </TableRow>
                );
              })}
              <TableRow>
                <TableCell className={FIRST}>Rok isporuke</TableCell>
                {c.quotes.map(q => <TableCell key={q.supplier.id} className={TD}>{q.supplier.leadDays === null ? '—' : `${q.supplier.leadDays} dana`}</TableCell>)}
              </TableRow>
              <TableRow className="hover:bg-transparent [&>td]:border-t-2 [&>td]:border-solid [&>td]:border-foreground [&>td]:py-3.5">
                <TableCell className={cn(FIRST, 'font-semibold')}>Ukupno</TableCell>
                {c.quotes.map(q => {
                  const isBest = q.total !== null && q.total === c.best;
                  return (
                    <TableCell key={q.supplier.id} className={cn(TD, 'text-lg font-semibold', isBest && CHEAP)}>
                      {q.total === null || incomplete(q) ? '—' : rsd(q.total)}
                      <div className={cn('font-sans text-xs font-medium', isBest ? 'text-ok' : 'text-muted-foreground')}>{q.total === null ? 'nema cene' : incomplete(q) ? 'nepotpuno' : isBest ? 'Najpovoljnije' : `+${rsd(q.total - (c.best ?? 0))}`}</div>
                    </TableCell>
                  );
                })}
              </TableRow>
            </TableBody>
          </Table>
        </section>
        <div className="flex flex-wrap gap-5">
          <section className="flex min-w-0 flex-[1_1_460px] flex-col gap-3 rounded-xl bg-dark p-6 text-background shadow-sm">
            <h2 className="m-0 flex items-center text-lg font-semibold">Najbolja kombinacija<Tip k="compare.split" align="right" /></h2>
            {c.split ? <>
              <p className={SPLIT_P}>Ploče, sečenje i kantovanje kod {c.split.sheetsAt.name}, radne ploče kod {c.split.worktopsAt.name}. Dve isporuke.</p>
              <div className="flex items-baseline justify-between border-0 border-t border-solid border-muted-foreground pt-3"><span>Ukupno</span><span className="font-mono text-[28px] text-[#A9D6BA]">{rsd(c.split.total)} RSD</span></div>
              <div className="text-sm text-[#C9C3B8]">{rsd(c.split.saving)} RSD jeftinije od najboljeg pojedinačnog dobavljača — app predlaže podelu samo kada ušteda pokrije dodatnu dostavu.</div>
              {!splitOpen ? <Button size="lg" className={cn(ONDARK, 'mt-1.5 justify-center')} onClick={() => setSplitOpen(true)}>Podeli narudžbinu i pošalji</Button> : <div className="flex flex-col gap-2">
                <Button size="lg" className={ONDARK} disabled={busy} onClick={() => sendTo([c.split!.sheetsAt], { tops: false, hw: false }, `Narudžbina — ${ref}`,
                  `Poštovani,\n\nnaručujem ploče, sečenje i kantovanje po priloženoj krojnoj listi (${pieces} ${partsWord(pieces)}).\nRadne ploče naručujem posebno.\n\nHvala`, `narudzbina-ploce-${base}`)}>
                  1 · {c.split.sheetsAt.name}: ploče, sečenje, kant</Button>
                <Button size="lg" className={ONDARK} disabled={busy} onClick={() => sendTo([c.split!.worktopsAt], { parts: false, edge: false, hw: false }, `Narudžbina radnih ploča — ${ref}`,
                  `Poštovani,\n\nnaručujem radne ploče sa izrezima po prilogu (${tops} kom).\n\nHvala`, `narudzbina-radne-ploce-${base}`)}>
                  2 · {c.split.worktopsAt.name}: radne ploče</Button>
              </div>}
            </> : <p className={SPLIT_P}>Podela narudžbine ne donosi uštedu — naruči sve kod najpovoljnijeg dobavljača.</p>}
          </section>
          <section className="flex min-w-0 flex-[1_1_420px] flex-col gap-2.5 rounded-xl border bg-card p-6 text-sm leading-normal shadow-sm">
            <h2 className="m-0 text-lg font-semibold">Odakle dolaze cene</h2>
            {[['Uvoz Excel/CSV cenovnika firme', 'ručno, svaki put kad stigne novi'], ['Firma sama održava cenovnik u Kroju', 'partnerski nalog'], ['Upit sa krojnom listom → odgovor sa cenom', 'za firme bez cenovnika']].map(([a, b], i) => (
              <div key={a} className={cn('flex justify-between gap-3 py-1.5', i < 2 && 'border-0 border-b border-solid border-line-soft')}><span>{a}</span><span className="text-muted-foreground">{b}</span></div>
            ))}
            {notes.map(n => <Alert key={n} className="border-[#B9D8BF] bg-accent-lightest"><AlertDescription className="text-accent-ink">{n}</AlertDescription></Alert>)}
          </section>
        </div>
        </Locked>
      </div>
    </AdminLayout>
  );
}

/** "+ Dodaj firmu i cenovnik": name, e-mail, lead time and (optionally) its price list; without a list it waits for an answer. */
function AddFirm({ project, taken, onSave, onCancel }: { project: Project; taken: string[]; onSave: (s: Supplier, unknown: string[]) => void; onCancel: () => void }) {
  const [f, setF] = useState({ name: '', email: '', lead: '' });
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <form className="flex flex-wrap items-end gap-x-3 gap-y-3 rounded-xl border border-dashed border-muted-foreground bg-card p-4" aria-label="Nova firma" onSubmit={async e => {
      e.preventDefault();
      if (!f.name.trim()) { setErr('Upiši naziv firme.'); return; }
      let id = fileSlug(f.name) || 'firma';
      while (taken.includes(id)) id += '-2';
      let prices: Supplier['prices'] = null, unknown: string[] = [];
      if (file) {
        try { const r = importPrices(await readSheetRows(file), project.materials); prices = supplierPrices(r); unknown = r.unknown; }
        catch { setErr(`„${file.name}“ nije moguće pročitati. Uvozi se Excel (.xlsx, .xls) ili CSV.`); return; }
      }
      const d = new Date();
      onSave({ id, name: f.name.trim(), updated: prices ? `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.` : '',
        leadDays: f.lead ? Number(f.lead) || null : null, prices, ...(f.email.trim() && { email: f.email.trim() }) }, unknown);
    }}>
      <label className={cn(FIELD, 'flex-[1_1_220px]')}>Naziv firme<Input className="font-normal" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      <label className={cn(FIELD, 'flex-[1_1_220px]')}>E-pošta (za upit i narudžbinu)<Input className="font-normal" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
      <label className={FIELD}>Rok isporuke (dana)<Input className="font-mono font-normal" inputMode="numeric" value={f.lead} onChange={e => setF({ ...f, lead: e.target.value.replace(/\D/g, '') })} /></label>
      <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
        {/* type="button": inside the form a plain Button submits it */}
        <Button type="button" variant="outline" onClick={() => ref.current?.click()}><Upload />{file ? file.name : 'Cenovnik firme (Excel/CSV)…'}</Button>
        <input ref={ref} type="file" hidden accept=".csv,.xlsx,.xls" onChange={e => setFile(e.target.files?.[0] ?? null)} />
        <span>{file ? '' : 'bez cenovnika: firma čeka odgovor na upit'}</span>
      </div>
      {err && <Alert role="alert" variant="destructive" className="flex-[1_1_100%]"><AlertDescription>{err}</AlertDescription></Alert>}
      <div className="flex gap-2"><Button type="submit">Dodaj firmu</Button><Button type="button" variant="outline" onClick={onCancel}>Otkaži</Button></div>
    </form>
  );
}
