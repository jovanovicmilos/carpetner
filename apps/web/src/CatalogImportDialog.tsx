// Katalog i cene → Uvoz (design/screens/KatalogUvoz.html, KatalogUvozProvera.html; docs/ADMIN_KATALOG.md §6): 4 steps.
// 1 Šta uvoziš: section, the template's columns (required, format, example) and its first rows, Preuzmi šablon CSV / Excel.
// 2 Fajl: CSV or Excel (first sheet) + optional ZIP of pictures. 3 Kolone: automatic mapping, each column a Select.
// 4 Provera: the server's dry run per row (Novo / Izmena old → new / Greška), "Artikli kojih nema u fajlu", apply.
// Nothing changes before apply; after apply the toast's Poništi puts back what the import changed (snapshot of the
// catalogue before it): new items / suppliers deleted (owner only on the server), changed ones get their old fields.
import { autoMap, parseCsv, rowsToRecords, SECTIONS as IMPORT, type ImportRow, type ImportSection } from 'engine';
import { Check, ChevronRight, Download, FileSpreadsheet, FolderArchive, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { loadCatalog, rsd, useCatalog, type CatalogItem, type Supplier } from './catalogData';
import { FORMATS } from './importFormats';
import { api } from './session';
import { download } from './ui';

const TITLES: [ImportSection, string, string][] = [
  ['ploce', 'Ploče', 'ploce.csv'], ['kant', 'Kant', 'kant.csv'], ['okov', 'Okov', 'okov.csv'], ['repro', 'Repro materijal', 'repro.csv'],
  ['aparati', 'Aparati', 'aparati.csv'], ['usluge', 'Usluge i rad', 'usluge.csv'], ['dobavljaci', 'Dobavljači', 'dobavljaci.csv'],
  ['cenovnik', 'Cenovnik dobavljača', 'cenovnik-dobavljaca.csv'],
];
const STEPS = ['Šta uvoziš', 'Fajl', 'Kolone', 'Provera'];
/** Server row errors (codes) in Serbian; the engine's own row errors are already Serbian. */
const ERR: Record<string, string> = {
  invalid_unit: 'nepoznata jedinica', duplicate_row: 'isti artikal je već u fajlu', unknown_item: 'nema ga u katalogu (šifra ne odgovara)',
  invalid_images: 'slika nije ispravna', missing_name: 'nedostaje naziv', invalid_pib: 'PIB nije ispravan (9 cifara)', invalid_email: 'e-pošta nije ispravna',
  missing_supplier: 'nedostaje dobavljač', invalid_price: 'cena nije ispravna', invalid_validFrom: 'datum nije GGGG-MM-DD', invalid_categories: 'nepoznata kategorija',
};
const err = (e: string) => ERR[e] ?? (/^[a-z_]+$/.test(e) ? e.replace(/_/g, ' ') : e);
interface DryRow { line: number; status: 'new' | 'update' | 'same' | 'error'; error?: string; oldPrice?: number; newPrice?: number; newSupplier?: string }
interface Dry { rows: DryRow[]; counts: { new: number; update: number; same: number; error: number; archived: number } }
const STATUS: Record<string, [string, string]> = { new: ['Novo', 'bg-[#E2EFE6] text-accent-ink'], update: ['Izmena', 'bg-[#FFF4D6] text-[#7A5300]'], error: ['Greška', 'bg-[#FBE3D3] text-[#7C2D0A]'] };

async function readTable(f: File): Promise<string[][]> {
  if (/\.(csv|txt)$/i.test(f.name) || f.type === 'text/csv') return parseCsv(await f.text());
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
  return XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' })
    .map(r => r.map(v => (typeof v === 'number' ? String(v).replace('.', ',') : String(v)))).filter(r => r.some(v => v.trim()));
}
/** Pictures of a ZIP by file name (lower case, without folders). SheetJS's CFB reads ZIP containers. */
async function readZip(f: File): Promise<Map<string, File>> {
  const XLSX = await import('xlsx');
  const z = XLSX.CFB.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' }) as { FileIndex: { name: string; type: number; content: Uint8Array }[] };
  const out = new Map<string, File>();
  for (const e of z.FileIndex) if (e.type === 2 && /\.(png|jpe?g|webp)$/i.test(e.name))
    out.set(e.name.toLowerCase(), new File([new Uint8Array(e.content)], e.name, { type: /\.png$/i.test(e.name) ? 'image/png' : /\.webp$/i.test(e.name) ? 'image/webp' : 'image/jpeg' }));
  return out;
}

export function CatalogImportDialog({ open, start, onClose, onDone, prepare }: {
  open: boolean; start: ImportSection; onClose: () => void;
  onDone: (text: string, undo: () => Promise<unknown>) => void;
  /** CatalogItemSheet's picture preparation (scale + thumbnail). */
  prepare: (f: File, board?: boolean) => Promise<{ data: string; thumb: string }>;
}) {
  const org = useCatalog(s => s.org);
  const [step, setStep] = useState(1), [sec, setSec] = useState<ImportSection>(start), [example, setExample] = useState<string[][]>([]);
  const [file, setFile] = useState<File | null>(null), [table, setTable] = useState<string[][]>([]), [zip, setZip] = useState<Map<string, File> | null>(null);
  const [map, setMap] = useState<(string | null)[]>([]), [dry, setDry] = useState<Dry | null>(null), [missing, setMissing] = useState<'keep' | 'archive'>('keep');
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const pick = useRef<HTMLInputElement>(null), pickZip = useRef<HTMLInputElement>(null);
  const title = TITLES.find(t => t[0] === sec)!, cols = IMPORT[sec].columns, items = IMPORT[sec].kind === 'items';
  useEffect(() => { if (open) { setStep(1); setSec(start); setFile(null); setTable([]); setZip(null); setDry(null); setProblem(''); setMissing('keep'); } }, [open, start]);
  useEffect(() => { void fetch(`/templates/${title[2]}`).then(r => r.text()).then(t => setExample(parseCsv(t)), () => setExample([])); }, [title]);
  const records = (): ImportRow[] => rowsToRecords(sec, table, map);

  const template = async (kind: 'csv' | 'xlsx') => {
    const text = await fetch(`/templates/${title[2]}`).then(r => r.text());
    if (kind === 'csv') return download(title[2], `﻿${text}`, 'text/csv;charset=utf-8');
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(parseCsv(text)), title[1].slice(0, 31));
    download(title[2].replace('.csv', '.xlsx'), XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  };
  const choose = async (f: File | undefined) => {
    if (!f) return;
    setProblem('');
    try {
      const t = await readTable(f);
      if (t.length < 2) throw new Error('U fajlu nema redova ispod zaglavlja.');
      setFile(f); setTable(t); setMap(autoMap(sec, t[0])); setDry(null);
    } catch (e) { setProblem(e instanceof Error && e.message.startsWith('U fajlu') ? e.message : 'Fajl nije pročitan — sačuvaj ga kao CSV (UTF-8) ili .xlsx.'); }
  };
  const check = async (m = missing) => {
    setBusy(true); setProblem('');
    try { setDry(await api<Dry>('POST', `/organizations/${org}/import`, { section: sec, rows: records(), ...(items && { missing: m }) })); }
    catch { setProblem('Provera nije uspela — proveri vezu i pokušaj ponovo.'); }
    finally { setBusy(false); }
  };
  const next = async () => { if (step === 3) await check(); setStep(s => Math.min(4, s + 1)); };

  const apply = async () => {
    setBusy(true); setProblem('');
    const before = useCatalog.getState();
    try {
      // Pictures named in the file and found in the ZIP are uploaded now; their ids replace the file names.
      const rows = records();
      if (zip) for (const r of rows) {
        const name = String((r.data?.attrs as Record<string, unknown> | undefined)?.slika ?? r.data?.logo ?? '').toLowerCase().split('/').pop() ?? '';
        const f = name && zip.get(name);
        if (!f || !r.data) continue;
        const { id } = await api<{ id: string }>('POST', `/organizations/${org}/files`, await prepare(f, sec === 'ploce'));
        if (sec === 'dobavljaci') r.data.logo = id; else r.data.images = [id];
      }
      const res = await api<Dry>('POST', `/organizations/${org}/import`, { section: sec, rows, apply: true, ...(items && { missing }) });
      await loadCatalog();
      const c = res.counts;
      onDone(`Uvezeno ${c.new} novih, izmenjeno ${c.update}, preskočeno ${c.error} (greške).`, () => undoImport(before.items, before.suppliers));
      onClose();
    } catch { setProblem('Uvoz nije primenjen — proveri vezu i pokušaj ponovo.'); }
    finally { setBusy(false); }
  };

  const shown = dry?.rows.filter(r => r.status !== 'same') ?? [];
  const readPrice = new Map(step === 4 ? records().map(r => [r.line, r.data?.price as number | undefined]) : []);
  // Code and name as written in the file (a row with an error has no read data).
  const cell = (r: DryRow, key: string) => (map.includes(key) ? table[r.line - 1]?.[map.indexOf(key)] ?? '' : '');
  const ok = (dry?.counts.new ?? 0) + (dry?.counts.update ?? 0);
  const canNext = step === 1 || (step === 2 && table.length > 1) || (step === 3 && cols.every(c => !c.required || map.includes(c.key)));

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent showCloseButton={false} className="top-10 flex max-h-[calc(100%-80px)] w-[980px] max-w-[calc(100%-32px)] translate-y-0 flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[980px]">
        <header className="flex items-center gap-3 border-0 border-b border-solid border-border px-5 py-4">
          <DialogTitle className="flex-1 text-[20px] font-semibold">Uvoz u katalog</DialogTitle>
          <DialogDescription className="sr-only">Uvoz artikala, dobavljača ili cenovnika dobavljača iz CSV ili Excel fajla u četiri koraka.</DialogDescription>
          <Button variant="ghost" size="icon" aria-label="Zatvori" onClick={onClose}><X /></Button>
        </header>
        <nav aria-label="Koraci uvoza" className="flex items-center gap-2.5 border-0 border-b border-solid border-[#EFEBE4] bg-[#FAF8F4] px-5 py-3">
          {STEPS.map((t, i) => { const n = i + 1, cur = step === n, done = step > n; return (
            <Fragment key={t}>
              <span aria-current={cur ? 'step' : undefined} className="inline-flex items-center gap-2">
                <span className={cn('inline-flex size-6 flex-none items-center justify-center rounded-full font-mono text-[12px] font-semibold', done ? 'bg-[#8CC5A2] text-foreground' : cur ? 'bg-[#1F2B24] text-white' : 'border-[1.5px] border-solid border-[#BDB6AA] text-[#8A8378]')}>
                  {done ? <Check className="size-3.5" aria-hidden="true" /> : n}</span>
                <span className={cn('text-[14px]', cur ? 'font-semibold text-foreground' : done ? 'text-foreground' : 'text-[#8A8378]')}>{t}</span>
              </span>
              {i < 3 && <ChevronRight className="size-3.5 flex-none text-[#8A8378]" aria-hidden="true" />}
            </Fragment>); })}
        </nav>

        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-[18px]">
          {problem && <Alert variant="destructive" role="alert"><AlertDescription>{problem}</AlertDescription></Alert>}
          {step === 1 && <>
            <div className="flex items-end gap-3">
              <label className="flex w-[280px] flex-col gap-1.5 text-[13.5px] font-medium">Šta uvoziš
                <Select value={sec} onValueChange={v => { setSec(v as ImportSection); setFile(null); setTable([]); setDry(null); }}>
                  <SelectTrigger aria-label="Šta uvoziš" className="w-full font-normal"><SelectValue /></SelectTrigger>
                  <SelectContent>{TITLES.map(([k, t]) => <SelectItem key={k} value={k}>{t}</SelectItem>)}</SelectContent>
                </Select></label>
              <span className="flex-1" />
              <Button variant="outline" onClick={() => void template('csv')}><Download />Preuzmi šablon CSV</Button>
              <Button variant="outline" onClick={() => void template('xlsx')}><Download />Preuzmi šablon Excel</Button>
            </div>
            <Alert className="border-0 bg-ok-soft text-ok"><AlertDescription className="flex flex-wrap gap-x-[18px] gap-y-1 text-ok">
              <span><strong>Kodiranje</strong> UTF-8</span><span><strong>Razdvajač</strong> ; (prepoznaje i ,)</span><span><strong>Decimale</strong> zarez ili tačka</span>
              <span><strong>Cene</strong> u dinarima bez PDV-a, npr. 1240,00</span><span><strong>Slike</strong> ime fajla u ZIP-u ili https adresa</span>
            </AlertDescription></Alert>
            <h3 className="mt-1 mb-0 text-[15px]">Kolone fajla „{title[2]}“ — redom, * je obavezno</h3>
            <div className="overflow-hidden rounded-lg border border-solid border-border">
              <Table className="text-[13.5px]"><TableHeader className="bg-[#FAF8F4]"><TableRow><TableHead>Kolona</TableHead><TableHead>Obavezno</TableHead><TableHead>Format</TableHead><TableHead>Primer</TableHead></TableRow></TableHeader>
                <TableBody>{cols.map(c => (
                  <TableRow key={c.key}><TableCell className={cn('font-mono text-[12.5px]', c.required && 'font-semibold')}>{c.key}</TableCell><TableCell>{c.required ? 'da' : ''}</TableCell>
                    <TableCell className="whitespace-normal text-muted-foreground">{FORMATS[sec]?.[c.key]?.[0]}</TableCell><TableCell className="font-mono text-[12.5px]">{FORMATS[sec]?.[c.key]?.[1]}</TableCell></TableRow>))}
                </TableBody></Table>
            </div>
            <h3 className="mt-1 mb-0 text-[15px]">Kako izgleda u Excelu (prva 3 reda šablona)</h3>
            <div className="overflow-x-auto rounded-lg border border-solid border-border">
              <Table className="font-mono text-[12px]"><TableHeader className="bg-[#FAF8F4]"><TableRow>{(example[0] ?? []).map((h, i) => <TableHead key={i} className="font-mono">{h}</TableHead>)}</TableRow></TableHeader>
                <TableBody>{example.slice(1, 4).map((r, i) => <TableRow key={i}>{r.map((v, j) => <TableCell key={j}>{v}</TableCell>)}</TableRow>)}</TableBody></Table>
            </div>
          </>}

          {step === 2 && <>
            <input ref={pick} type="file" hidden accept=".csv,.txt,.xlsx,.xls,text/csv" onChange={e => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
            <input ref={pickZip} type="file" hidden accept=".zip,application/zip" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readZip(f).then(setZip, () => setProblem('ZIP nije pročitan.')); }} />
            <div className="grid grid-cols-[1.4fr_1fr] gap-3.5">
              <div onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void choose(e.dataTransfer.files[0]); }}
                className={cn('flex flex-col items-center gap-2 rounded-[10px] border-[1.5px] border-dashed p-[26px] text-center', file ? 'border-[#8CC5A2] bg-[#F2F8F4]' : 'border-[#BDB5A6] bg-[#FAF8F4]')}>
                <FileSpreadsheet className="size-9 text-primary" aria-hidden="true" />
                <strong className="text-[15px]">{file ? file.name : 'Prevuci CSV ili Excel ovde'}</strong>
                <span className="text-[13px] text-muted-foreground">{file ? `${table.length - 1} redova · ${/\.xlsx?$/i.test(file.name) ? 'Excel, prvi list' : 'UTF-8'}` : `šablon: ${title[2]}`}</span>
                <Button variant="outline" size="sm" onClick={() => pick.current?.click()}>{file ? 'Izaberi drugi fajl' : 'Izaberi fajl'}</Button>
              </div>
              <div className="flex flex-col items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-[#BDB5A6] bg-[#FAF8F4] p-[26px] text-center text-muted-foreground">
                <FolderArchive className="size-7" aria-hidden="true" />
                <strong className="text-[14px] text-foreground">Slike (nije obavezno)</strong>
                <span className="text-[13px]">{zip ? `${zip.size} slika u ZIP-u` : `ZIP sa slikama — imena fajlova kao u koloni „${sec === 'dobavljaci' ? 'logo' : 'slika'}“`}</span>
                <Button variant="outline" size="sm" onClick={() => pickZip.current?.click()}>{zip ? 'Drugi ZIP' : 'Dodaj ZIP'}</Button>
              </div>
            </div>
            <p className="m-0 text-[13px] text-muted-foreground">CSV ili Excel (.xlsx — uzima se prvi list). Ništa se ne menja dok ne potvrdiš u koraku 4.</p>
          </>}

          {step === 3 && <>
            <p className="m-0 text-[14px] text-[#3D3A35]">Kolone su uparene po nazivu. Proveri — za kolonu koja ne treba izaberi „— ne uvozi —“.</p>
            <div className="rounded-lg border border-solid border-border">
              <Table className="text-[13.5px]"><TableHeader className="bg-[#FAF8F4]"><TableRow><TableHead>Kolona u fajlu</TableHead><TableHead className="w-[280px]">Polje u Kroju</TableHead><TableHead>Prvi red</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{table[0]?.map((h, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono text-[12.5px]">{h}</TableCell>
                    <TableCell><Select value={map[i] ?? 'none'} onValueChange={v => setMap(m => m.map((x, j) => (j === i ? (v === 'none' ? null : v) : x === v ? null : x)))}>
                      <SelectTrigger aria-label={`Polje za kolonu ${h}`} className="w-full font-normal"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="none">— ne uvozi —</SelectItem>{cols.map(c => <SelectItem key={c.key} value={c.key}>{c.key}{c.required ? ' *' : ''}</SelectItem>)}</SelectContent>
                    </Select></TableCell>
                    <TableCell className="max-w-[260px] truncate font-mono text-[12.5px] text-muted-foreground">{table[1]?.[i]}</TableCell>
                    <TableCell className={cn('text-[12.5px]', map[i] ? 'text-[#1F5A2A]' : 'text-[#7C2D0A]')}>{map[i] ? (map[i] === autoMap(sec, table[0])[i] ? 'automatski' : 'ručno') : 'nije prepoznato'}</TableCell>
                  </TableRow>))}
                </TableBody></Table>
            </div>
            {!canNext && <p className="m-0 text-[13px] text-[#7C2D0A]">Nedostaju obavezne kolone: {cols.filter(c => c.required && !map.includes(c.key)).map(c => c.key).join(', ')}.</p>}
          </>}

          {step === 4 && <>
            <div className="flex gap-2.5">
              {([['Novo', dry?.counts.new, 'text-accent-ink', ''], ['Izmena cene ili podataka', dry?.counts.update, 'text-[#7A5300]', ''], ['Greška — preskače se', dry?.counts.error, 'text-[#7C2D0A]', 'border-[#F0B08C]']] as const).map(([t, n, c, b]) => (
                <Card key={t} className={cn('flex flex-1 flex-col gap-0.5 px-3.5 py-3 shadow-none', b)}><span className={cn('text-[13px]', b ? 'text-[#7C2D0A]' : 'text-muted-foreground')}>{t}</span><strong className={cn('font-mono text-[24px]', c)}>{busy && !dry ? '…' : n ?? 0}</strong></Card>))}
            </div>
            {dry && dry.counts.same > 0 && <p className="m-0 text-[13px] text-muted-foreground">{dry.counts.same} bez promene (isti podaci kao u katalogu).</p>}
            {shown.length > 0 && <div className="overflow-hidden rounded-lg border border-solid border-border">
              <Table className="text-[13.5px]"><TableHeader className="bg-[#FAF8F4]"><TableRow><TableHead>Status</TableHead><TableHead>{sec === 'dobavljaci' ? 'PIB' : 'Šifra'}</TableHead><TableHead>Naziv</TableHead>
                <TableHead className="text-right">Stara cena</TableHead><TableHead className="text-right">Nova cena</TableHead><TableHead>Napomena</TableHead></TableRow></TableHeader>
                <TableBody>{shown.map(r => (
                  <TableRow key={r.line}>
                    <TableCell><span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap', STATUS[r.status][1])}>{STATUS[r.status][0]}</span></TableCell>
                    <TableCell className="font-mono text-[12.5px]">{cell(r, sec === 'dobavljaci' ? 'pib' : sec === 'cenovnik' ? 'sifra_dobavljaca' : 'sifra') || cell(r, 'nasa_sifra')}</TableCell>
                    <TableCell className="whitespace-normal">{cell(r, 'naziv')}</TableCell>
                    <TableCell className="text-right font-mono text-[12.5px] text-[#8A8378]">{r.oldPrice !== undefined && r.oldPrice !== r.newPrice ? rsd(r.oldPrice) : ''}</TableCell>
                    <TableCell className="text-right font-mono text-[12.5px] font-semibold">{(p => (p !== undefined ? rsd(p) : cell(r, 'cena_rsd')))(r.newPrice ?? readPrice.get(r.line))}</TableCell>
                    <TableCell className="text-[12.5px] whitespace-normal text-[#7C2D0A]">{r.error ? err(r.error) : r.newSupplier ? <span className="text-muted-foreground">novi dobavljač: {r.newSupplier}</span> : ''}</TableCell>
                  </TableRow>))}
                </TableBody></Table>
            </div>}
            {items && <div className="flex items-center gap-3">
              <span className="text-[14px]">Artikli kojih nema u fajlu:</span>
              <Tabs value={missing} onValueChange={v => { setMissing(v as 'keep' | 'archive'); void check(v as 'keep' | 'archive'); }}>
                <TabsList aria-label="Artikli kojih nema u fajlu" className="w-[300px]"><TabsTrigger value="keep">Ostavi kakvi jesu</TabsTrigger><TabsTrigger value="archive">Arhiviraj</TabsTrigger></TabsList>
              </Tabs>
              {missing === 'archive' && dry && <span className="text-[13px] text-muted-foreground">arhivira se {dry.counts.archived}</span>}
            </div>}
          </>}
        </div>

        <footer className="flex items-center gap-2 border-0 border-t border-solid border-border bg-[#FAF8F4] px-5 py-3.5">
          <span className="text-[12.5px] text-muted-foreground">Ceo uvoz se može poništiti jednim klikom posle primene.</span>
          <span className="flex-1" />
          <Button variant="outline" onClick={onClose}>Otkaži</Button>
          {step > 1 && <Button variant="outline" onClick={() => setStep(s => s - 1)}>Nazad</Button>}
          {step < 4 ? <Button disabled={!canNext || busy} onClick={() => void next()}>Dalje</Button>
            : <Button disabled={busy || !dry || (!ok && !dry.counts.archived)} onClick={() => void apply()}>Uvezi {ok} ispravnih</Button>}
        </footer>
      </DialogContent>
    </Dialog>
  );
}

/** Poništi a whole import: back to the catalogue as it was before (items and suppliers by id). */
async function undoImport(items: CatalogItem[], suppliers: Supplier[]) {
  const org = useCatalog.getState().org;
  await loadCatalog();
  const now = useCatalog.getState();
  const strip = <T extends { id: string; updatedAt: string }>(x: T) => { const { id: _i, updatedAt: _u, ...rest } = x; return rest; };
  const nulls = (o: Record<string, unknown>, keys: string[]) => ({ ...o, ...Object.fromEntries(keys.filter(k => o[k] === undefined).map(k => [k, null])) });
  for (const i of now.items) {
    const old = items.find(x => x.id === i.id);
    if (!old) await api('DELETE', `/catalog/${i.id}`);
    else if (old.updatedAt !== i.updatedAt) await api('PUT', `/catalog/${i.id}`, nulls(strip(old), ['sub', 'code', 'maker', 'price', 'role', 'look']));
  }
  for (const s of now.suppliers) {
    const old = suppliers.find(x => x.id === s.id);
    if (!old) await api('DELETE', `/suppliers/${s.id}`);
    else if (old.updatedAt !== s.updatedAt) await api('PUT', `/suppliers/${s.id}`, nulls(strip(old), ['pib', 'address', 'place', 'contact', 'phone', 'email', 'leadDays', 'delivery', 'freeFrom', 'logo']));
  }
  if (org) await loadCatalog();
}
