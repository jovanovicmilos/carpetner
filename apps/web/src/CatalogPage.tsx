// Katalog i cene → item sections (design/screens/Katalog.html, KatalogTabela.html; docs/ADMIN_KATALOG.md §3.1): one list for
// Ploče, Kant, Okov, Repro, Aparati, Usluge — header with Uvezi / Izvezi / + Dodaj, the missing-default warning, search,
// supplier and sort Selects, Paleta | Tabela, group chips and filters, cards grouped by sub-category or the table with
// inline price, and the bulk bar for selected items. Data: catalogData.ts (server only).
import { parseCsv, recordsToCsv, type ImportSection } from 'engine';
import { Download, ImageIcon, Plus, Search, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { Navigate, useParams } from 'react-router';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { AdminLayout } from './AdminLayout';
import {
  deleteItem, drawing, groupOf, groupsOf, groupTitle, loadCatalog, mainSupplier, missingRoles, roleT, rsd, saveItem, sectionOf, thumbUrl, toPara, unitT,
  useCatalog, type CatalogItem, type SectionKey,
} from './catalogData';
import type { PicPath } from './catalogPic';
import { CatalogImportDialog } from './CatalogImportDialog';
import { PriceRules } from './CatalogRules';
import { emptySupplier, SupplierList, SupplierSheet, type SupplierDraft } from './CatalogSuppliers';
import { CatalogItemSheet, emptyDraft, prepare, type Draft } from './CatalogItemSheet';
import { ApiError, useSession } from './session';
import { download } from './ui';

type Flt = 'all' | 'noprice' | 'nopic' | 'arch';
type Sort = 'naziv' | 'cena' | 'cenaD';
const PILL = 'h-8 gap-1.5 rounded-full border-border bg-white px-3 text-[13px] font-medium text-[#3D3A35] hover:bg-background aria-pressed:border-[#1F2B24] aria-pressed:bg-[#1F2B24] aria-pressed:text-white';
const BULK = 'h-8 bg-[#2A3A31] px-3 text-[13px] text-white hover:bg-[#33473B] hover:text-white';

/** The item's picture: the uploaded one (thumbnail), else the drawing of its kind. */
function Picture({ item, items, className, label }: { item: CatalogItem; items: CatalogItem[]; className?: string; label?: string }) {
  const id = item.images[0], [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return void setSrc(null);
    let live = true;
    thumbUrl(id).then(u => live && setSrc(u), () => {});
    return () => { live = false; };
  }, [id]);
  // one frame for every picture (ADMIN_KATALOG §7): boards cut from the centre, products whole on white
  if (src) return <img src={src} alt={label ?? ''} className={cn('block', item.category === 'board' ? 'object-cover object-center' : 'bg-white object-contain', className)} />;
  return <Drawing paths={drawing(item, items)} label={label} className={className} />;
}
function Drawing({ paths, label, className }: { paths: PicPath[]; label?: string; className?: string }) {
  return (
    <svg viewBox="0 0 160 120" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={cn('block', className)}>
      {paths.map((q, i) => <path key={i} d={q.d} fill={q.f} stroke={q.s} strokeWidth={q.w} strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  );
}

/** Price typed in the table: Enter / leaving the field saves, Esc puts the old one back. */
function PriceCell({ item }: { item: CatalogItem }) {
  const shown = item.price === undefined ? '' : rsd(item.price).replace(/\./g, '');
  const [v, setV] = useState(shown), [bad, setBad] = useState(false);
  useEffect(() => setV(shown), [shown]);
  const commit = () => {
    if (v === shown) return;
    const p = v.trim() ? toPara(v) : undefined;
    if (Number.isNaN(p)) return setBad(true);
    setBad(false);
    void saveItem(item.id, { price: p ?? (null as unknown as undefined) }).catch(() => setV(shown));
  };
  const key = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setV(shown); setBad(false); } };
  return <Input aria-label={`Cena ${item.name}`} aria-invalid={bad || undefined} value={v} onChange={e => setV(e.target.value)} onBlur={commit} onKeyDown={key}
    className="h-8 text-right font-mono text-[13px]" inputMode="decimal" />;
}

export function CatalogPage() {
  const { section = 'okov' } = useParams();
  const isSup = section === 'dobavljaci', isRules = section === 'pravila';
  const meta = isRules ? (['okov', 'Pravila cene', 'Marža, PDV, otpad i zaokruživanje ploča.', ''] as const) : isSup ? (['okov', 'Dobavljači', 'Pilane i prodavci: kontakt, rok, dostava i njihove cene.', ''] as const) : sectionOf(section);
  const { items: all, suppliers, loaded, error, org } = useCatalog();
  const session = useSession(s => s.session), workshops = useSession(s => s.workshops);
  const [q, setQ] = useState(''), [group, setGroup] = useState('all'), [flt, setFlt] = useState<Flt>('all'), [supF, setSupF] = useState('all');
  const [sort, setSort] = useState<Sort>('naziv'), [view, setView] = useState<'paleta' | 'tabela'>('paleta'), [chk, setChk] = useState<Set<string>>(new Set());
  const [pct, setPct] = useState(''), [askDel, setAskDel] = useState(false), [notice, setNotice] = useState('');
  const [supSheet, setSupSheet] = useState<SupplierDraft | null>(null), [impSec, setImpSec] = useState<ImportSection | null>(null);
  const [imp, setImp] = useState(false), [sheet, setSheet] = useState<Draft | null>(null), [toast, setToast] = useState<{ text: string; undo?: () => Promise<unknown> } | null>(null);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { void loadCatalog(); }, [session?.user._id, workshops[0]?.id]);
  useEffect(() => { setQ(''); setGroup('all'); setFlt('all'); setSupF('all'); setChk(new Set()); setNotice(''); setSheet(null); setSupSheet(null); }, [section]);

  const sec = (meta?.[0] ?? 'okov') as SectionKey, category = meta?.[3] ?? '';
  const supName = useMemo(() => new Map(suppliers.map(s => [s.id, s.name])), [suppliers]);
  const mine = useMemo(() => all.filter(i => i.category === category), [all, category]);
  const ql = q.trim().toLowerCase();
  const list = mine.filter(i => {
    if (flt === 'arch' ? !i.archived : i.archived) return false;
    if (flt === 'noprice' && i.price !== undefined) return false;
    if (flt === 'nopic' && i.images.length) return false;
    if (group !== 'all' && groupOf(sec, i) !== group) return false;
    if (supF !== 'all' && !i.supplierPrices.some(p => p.supplierId === supF)) return false;
    const sups = i.supplierPrices.map(p => supName.get(p.supplierId) ?? '').join(' ');
    return !ql || `${i.name} ${i.code ?? ''} ${i.maker ?? ''} ${sups}`.toLowerCase().includes(ql);
  }).sort((a, b) => (sort === 'naziv' ? a.name.localeCompare(b.name, 'sr') : sort === 'cena' ? (a.price ?? 0) - (b.price ?? 0) : (b.price ?? 0) - (a.price ?? 0)));
  // Groups: the section's own order, then any other sub-category found in the data.
  const active = mine.filter(i => !i.archived);
  const groupKeys = [...groupsOf(sec).map(g => g[0]), ...new Set(mine.map(i => groupOf(sec, i)).filter(g => !groupsOf(sec).some(x => x[0] === g)))];
  const chips = [['all', 'Sve', active.length] as const, ...groupKeys.map(g => [g, groupTitle(sec, g), active.filter(i => groupOf(sec, i) === g).length] as const)]
    .filter(([g, , n]) => g === 'all' || n > 0 || groupsOf(sec).some(x => x[0] === g));
  const groups = groupKeys.map(g => ({ g, t: groupTitle(sec, g), cards: list.filter(i => groupOf(sec, i) === g) })).filter(x => x.cards.length);
  const missing = loaded && org ? missingRoles(all, category) : [];
  const picked = list.filter(i => chk.has(i.id));
  const toggle = (id: string) => setChk(c => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const fail = (e: unknown) => setNotice(e instanceof ApiError && e.code === 'owner_only' ? 'Brisanje može samo vlasnik radionice — arhiviraj umesto toga.' : 'Nije sačuvano — proveri vezu i pokušaj ponovo.');
  const bulk = async (fn: (i: CatalogItem) => Promise<unknown>) => { setNotice(''); try { for (const i of picked) await fn(i); setChk(new Set()); } catch (e) { fail(e); } };
  const bulkPct = () => {
    const k = Number(pct.replace(',', '.'));
    if (!Number.isFinite(k) || !k) return;
    void bulk(i => (i.price === undefined ? Promise.resolve() : saveItem(i.id, { price: Math.round((i.price * (100 + k)) / 100), source: 'masovno' })));
    setPct('');
  };
  const activeSup = suppliers.filter(x => !x.archived);
  const count = isSup ? activeSup.length : active.length;
  const exportAs = async (kind: 'csv' | 'xlsx') => {
    const rows = mine.filter(i => !i.archived).map(i => ({ ...i, supplier: supName.get(mainSupplier(i)?.supplierId ?? '') }));
    const csv = isSup ? recordsToCsv('dobavljaci', activeSup as unknown as Record<string, unknown>[]) : recordsToCsv(sec, rows);
    if (kind === 'csv') return download(`katalog-${isSup ? 'dobavljaci' : sec}.csv`, `﻿${csv}`, 'text/csv;charset=utf-8');
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(parseCsv(csv)), meta?.[1] ?? sec);
    download(`katalog-${isSup ? 'dobavljaci' : sec}.xlsx`, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  };

  if (!meta) return <Navigate to="/admin/katalog/okov" replace />;
  const card = (i: CatalogItem) => {
    const on = chk.has(i.id), sup = supName.get(mainSupplier(i)?.supplierId ?? '');
    return (
      <div key={i.id} role="button" tabIndex={0} aria-label={i.name} onClick={() => setSheet(i)} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSheet(i); } }} className={cn('group relative flex cursor-pointer flex-col overflow-hidden rounded-[10px] border border-solid border-border bg-white text-left transition-[box-shadow,border-color] hover:border-[#BDB5A6] hover:shadow-[0_4px_12px_rgba(28,27,25,0.08)] focus-visible:border-primary focus-visible:shadow-[0_0_0_3px_rgba(46,107,78,0.3)] focus-visible:outline-none',
        on && 'border-primary shadow-[0_0_0_3px_rgba(46,107,78,0.25)]')}>
        <div className="relative aspect-[4/3] overflow-hidden border-0 border-b border-solid border-[#EFEBE4] bg-[#F7F5F0]">
          <Picture item={i} items={all} label={i.name} className="absolute inset-0 size-full" />
          <Checkbox checked={on} onCheckedChange={() => toggle(i.id)} onClick={e => e.stopPropagation()} aria-label={`Izaberi ${i.name}`}
            className={cn('absolute top-2 left-2 size-[22px] bg-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100', on && 'opacity-100')} />
          <span className="absolute top-2 right-2 left-10 flex flex-wrap justify-end gap-1">
            {i.isDefault && i.role && <Badge className="rounded-full bg-[#1F2B24] px-[7px] py-px text-[11.5px] text-white" title={roleT(i.role)}>Podrazumevano</Badge>}
            {i.price === undefined && <Badge className="rounded-full bg-[#FBE3D3] px-[7px] py-px text-[11.5px] text-[#7C2D0A]">Bez cene</Badge>}
            {i.archived && <Badge variant="secondary" className="rounded-full px-[7px] py-px text-[11.5px]">Arhivirano</Badge>}
          </span>
        </div>
        <div className="flex flex-1 flex-col gap-[3px] px-3 pt-2.5 pb-3">
          <strong className="line-clamp-2 min-h-[35px] text-[13.5px] leading-[1.3] font-semibold">{i.name}</strong>
          <span className="truncate font-mono text-[12.5px] text-[#8A8378]">{[i.code, i.maker].filter(Boolean).join(' · ')}</span>
          {sup && <span className="truncate text-[12px] text-accent-ink">{sup}</span>}
          <span className="mt-auto flex items-baseline gap-1 pt-1 whitespace-nowrap">
            <strong className="font-mono text-[14px] font-semibold">{i.price === undefined ? '—' : rsd(i.price)}</strong>
            <span className="text-[12px] text-muted-foreground">/ {unitT(i.unit)}</span>
          </span>
        </div>
      </div>
    );
  };

  return (
    <AdminLayout>
      <div className="flex flex-wrap items-end gap-2.5">
        <div className="min-w-[300px] flex-1">
          <h1 className="m-0 flex items-center gap-2.5 text-[28px]">{meta[1]} <span className="font-mono text-[15px] font-medium text-[#8A8378]">{count || ''}</span></h1>
          <p className="mt-1 mb-0 text-[14.5px] text-muted-foreground">{meta[2]}</p>
        </div>
        {!isRules && <><Button variant="outline" disabled={!org} onClick={() => setImp(true)}><Upload />Uvezi</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" disabled={!count}><Download />Izvezi</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void exportAs('csv')}>CSV (za Excel i uvoz)</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void exportAs('xlsx')}>Excel (.xlsx)</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button disabled={!org} onClick={() => (isSup ? setSupSheet(emptySupplier()) : setSheet(emptyDraft(sec, category)))}><Plus />Dodaj</Button></>}
      </div>

      {isRules ? <PriceRules onSaved={text => setToast({ text })} /> : !session || (loaded && !org) ? (
        <Alert><AlertDescription>Katalog i cene se čuvaju na nalogu radionice. {session ? 'Napravi radionicu u Profilu radionice.' : 'Prijavi se da ih vidiš i menjaš.'}</AlertDescription></Alert>
      ) : error ? (
        <Alert variant="destructive"><AlertDescription><p>Katalog nije učitan — proveri vezu. <Button variant="link" className="h-auto p-0" onClick={() => void loadCatalog()}>Pokušaj ponovo</Button></p></AlertDescription></Alert>
      ) : isSup ? <>
        {notice && <Alert variant="destructive" role="alert"><AlertDescription>{notice}</AlertDescription></Alert>}
        <InputGroup className="w-[340px] max-w-full bg-white">
          <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput type="search" aria-label="Pretraga" value={q} onChange={e => setQ(e.target.value)} placeholder="Traži dobavljača ili mesto" />
        </InputGroup>
        {!loaded ? <p className="m-0 text-muted-foreground">Učitavam…</p> : <SupplierList q={q} onOpen={setSupSheet} />}
      </> : <>
        {missing.length > 0 && <Alert className="border-0 bg-warn-soft text-warn-ink"><AlertDescription className="text-warn-ink">Nema podrazumevanog artikla za: {missing.join(', ')} — obračun ih računa 0.</AlertDescription></Alert>}
        {notice && <Alert variant="destructive" role="alert"><AlertDescription>{notice}</AlertDescription></Alert>}

        <div className="flex flex-wrap items-center gap-2">
          <InputGroup className="w-[340px] max-w-full bg-white">
            <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput type="search" aria-label="Pretraga" value={q} onChange={e => setQ(e.target.value)} placeholder="Traži naziv, šifru, proizvođača, dobavljača" />
          </InputGroup>
          <Select value={supF} onValueChange={setSupF}>
            <SelectTrigger aria-label="Dobavljač" className="w-[190px] bg-white font-normal"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Svi dobavljači</SelectItem>{suppliers.filter(s => !s.archived).map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={sort} onValueChange={v => setSort(v as Sort)}>
            <SelectTrigger aria-label="Redosled" className="w-[160px] bg-white font-normal"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="naziv">Naziv A–Ž</SelectItem><SelectItem value="cena">Cena rastuće</SelectItem><SelectItem value="cenaD">Cena opadajuće</SelectItem></SelectContent>
          </Select>
          <span className="flex-1" />
          <Tabs value={view} onValueChange={v => setView(v as 'paleta' | 'tabela')}>
            <TabsList aria-label="Prikaz" className="w-[200px]"><TabsTrigger value="paleta">Paleta</TabsTrigger><TabsTrigger value="tabela">Tabela</TabsTrigger></TabsList>
          </Tabs>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map(([g, t, n]) => <Button key={g} variant="outline" aria-pressed={group === g} onClick={() => setGroup(g)} className={PILL}>{t} <span className="font-mono text-[11.5px] opacity-75">{n}</span></Button>)}
          <Separator orientation="vertical" className="mx-1.5 h-6!" />
          {([['all', 'Aktivni'], ['noprice', 'Bez cene'], ['nopic', 'Bez slike'], ['arch', 'Arhivirano']] as const).map(([f, t]) =>
            <Button key={f} variant="outline" aria-pressed={flt === f} onClick={() => setFlt(f)} className={PILL}>{t}</Button>)}
        </div>

        {!loaded ? <p className="m-0 text-muted-foreground">Učitavam katalog…</p> : !list.length ? (
          <div className="flex flex-col items-center gap-2.5 rounded-xl border-[1.5px] border-dashed border-[#BDB5A6] p-10 text-muted-foreground">
            <ImageIcon className="size-7" aria-hidden="true" />
            <strong className="text-[16px] text-foreground">{q ? `Nema rezultata za „${q}“.` : 'Ovde još nema artikala.'}</strong>
            <span className="text-[14px]">Dodaj prvi artikal ili uvezi cenovnik.</span>
            <div className="flex gap-2"><Button onClick={() => setSheet(emptyDraft(sec, category))}><Plus />Dodaj</Button><Button variant="outline" onClick={() => setImp(true)}><Upload />Uvezi</Button></div>
          </div>
        ) : view === 'paleta' ? groups.map(g => (
          <section key={g.g} className="flex flex-col gap-2.5">
            <h2 className="mt-1.5 mb-0 text-[15px] font-semibold">{g.t}<span className="ml-2 font-mono text-[12.5px] font-normal text-[#8A8378]">{g.cards.length}</span></h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-3">{g.cards.map(card)}</div>
          </section>
        )) : (
          <div className="overflow-hidden rounded-[10px] border border-solid border-border bg-white">
            <Table className="text-[13.5px]">
              <TableHeader className="bg-[#FAF8F4]"><TableRow>
                <TableHead className="w-[34px]"><Checkbox aria-label="Izaberi sve" checked={picked.length > 0 && picked.length === list.length ? true : picked.length ? 'indeterminate' : false}
                  onCheckedChange={v => setChk(v ? new Set(list.map(i => i.id)) : new Set())} /></TableHead>
                <TableHead className="w-[52px]" /><TableHead>Naziv · šifra</TableHead><TableHead>Proizvođač</TableHead><TableHead>Podkategorija</TableHead>
                <TableHead>Podrazumevano za</TableHead><TableHead>Dobavljač</TableHead><TableHead className="text-right">Cena (RSD)</TableHead><TableHead>Jed.</TableHead>
              </TableRow></TableHeader>
              <TableBody>{list.map(i => (
                <TableRow key={i.id} data-state={chk.has(i.id) ? 'selected' : undefined}>
                  <TableCell><Checkbox checked={chk.has(i.id)} onCheckedChange={() => toggle(i.id)} aria-label={`Izaberi ${i.name}`} /></TableCell>
                  <TableCell className="px-1.5 py-1"><Picture item={i} items={all} className="h-9 w-12 rounded border border-solid border-[#EFEBE4] bg-[#F7F5F0]" /></TableCell>
                  <TableCell><Button variant="link" className="h-auto p-0 text-[13.5px] font-medium text-foreground" onClick={() => setSheet(i)}>{i.name}</Button><div className="font-mono text-[12.5px] text-[#8A8378]">{i.code}</div></TableCell>
                  <TableCell>{i.maker}</TableCell><TableCell>{groupTitle(sec, groupOf(sec, i))}</TableCell>
                  <TableCell>{i.isDefault && i.role && <Badge className="rounded-full bg-[#1F2B24] px-[7px] py-px text-[11.5px] text-white">{roleT(i.role)}</Badge>}</TableCell>
                  <TableCell>{supName.get(mainSupplier(i)?.supplierId ?? '')}</TableCell>
                  <TableCell className="w-[130px]"><PriceCell item={i} /></TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">/ {unitT(i.unit)}</TableCell>
                </TableRow>))}
              </TableBody>
            </Table>
          </div>
        )}
      </>}

      {picked.length > 0 && (
        <div role="toolbar" aria-label="Izabrani artikli" className="fixed bottom-5 left-[calc(125px+50%)] z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-[10px] bg-[#1F2B24] py-2 pr-2.5 pl-4 text-white shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
          <strong className="mr-2 text-[14px] whitespace-nowrap">{picked.length} {picked.length === 1 ? 'izabran' : 'izabrano'}</strong>
          <Popover>
            <PopoverTrigger asChild><Button size="sm" className={BULK}>Promeni cenu ±%</Button></PopoverTrigger>
            <PopoverContent className="flex w-64 flex-col gap-2">
              <label className="text-sm font-medium" htmlFor="kat-pct">Promena cene u % (npr. 5 ili -3)</label>
              <Input id="kat-pct" inputMode="decimal" value={pct} onChange={e => setPct(e.target.value)} onKeyDown={e => e.key === 'Enter' && bulkPct()} />
              <Button size="sm" onClick={bulkPct}>Primeni na {picked.length}</Button>
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger asChild><Button size="sm" className={BULK} disabled={!suppliers.length}>Dodeli dobavljača</Button></PopoverTrigger>
            <PopoverContent className="w-64 p-1">
              {suppliers.filter(s => !s.archived).map(s => (
                <Button key={s.id} variant="ghost" className="w-full justify-start" onClick={() => void bulk(i => i.price === undefined ? Promise.resolve()
                  : saveItem(i.id, { supplierPrices: [...i.supplierPrices.filter(p => p.supplierId !== s.id), { supplierId: s.id, price: i.price }] }))}>{s.name}</Button>))}
            </PopoverContent>
          </Popover>
          <Button size="sm" className={BULK} onClick={() => void bulk(i => saveItem(i.id, { archived: flt !== 'arch' }))}>{flt === 'arch' ? 'Vrati iz arhive' : 'Arhiviraj'}</Button>
          <Button size="sm" className={cn(BULK, 'text-[#F7A58A] hover:text-[#F7A58A]')} onClick={() => setAskDel(true)}>Obriši</Button>
          <Button size="icon-sm" variant="ghost" aria-label="Poništi izbor" onClick={() => setChk(new Set())} className="text-[#BDB6AA] hover:bg-[#2A3A31] hover:text-white"><X /></Button>
        </div>
      )}
      <AlertDialog open={askDel} onOpenChange={setAskDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Obrisati {picked.length} {picked.length === 1 ? 'artikal' : 'artikala'}?</AlertDialogTitle>
            <AlertDialogDescription>Brisanje se ne može poništiti, a istorija cena se gubi. Arhiviran artikal ostaje u starim projektima i može da se vrati.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Otkaži</AlertDialogCancel>
            <Button variant="outline" onClick={() => { setAskDel(false); void bulk(i => saveItem(i.id, { archived: true })); }}>Arhiviraj</Button>
            <AlertDialogAction variant="destructive" onClick={() => void bulk(i => deleteItem(i.id))}>Ipak obriši</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <CatalogImportDialog open={imp} start={impSec ?? (isSup ? 'dobavljaci' : sec)} onClose={() => { setImp(false); setImpSec(null); }} onDone={(text, undo) => setToast({ text, undo })} prepare={prepare} />
      <SupplierSheet draft={supSheet} onClose={() => setSupSheet(null)} onSaved={(text, undo) => setToast({ text, undo })}
        onImport={() => { setSupSheet(null); setImpSec('cenovnik'); setImp(true); }}
        picture={i => <Picture item={i} items={all} className="size-full" />} />
      <CatalogItemSheet sec={sec} secTitle={meta[1]} draft={sheet} onClose={() => setSheet(null)} onSaved={(text, undo) => setToast({ text, undo })}
        picture={(images, d, cls) => <Picture item={{ ...d, id: d.id ?? '', updatedAt: '', images }} items={all} className={cls} />} />
      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3.5 rounded-lg bg-[#1F2B24] py-2.5 pr-3 pl-4 text-[14px] text-white shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
          {toast.text}
          {toast.undo && <Button variant="link" className="h-auto p-0 font-semibold text-[#8CC5A2]" onClick={() => { const u = toast.undo!; setToast(null); void u().catch(() => setNotice('Poništavanje nije uspelo — proveri vezu.')); }}>Poništi</Button>}
          <Button variant="ghost" size="icon-xs" aria-label="Zatvori" className="text-[#BDB6AA] hover:bg-[#2A3A31] hover:text-white" onClick={() => setToast(null)}><X /></Button>
        </div>
      )}
    </AdminLayout>
  );
}
