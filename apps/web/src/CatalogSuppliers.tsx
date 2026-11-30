// Katalog i cene → Dobavljači (design/screens/KatalogDobavljaci.html; docs/ADMIN_KATALOG.md §2, §4): supplier cards and the
// supplier sheet (Podaci, Prodaje, Njegove cene with Uvezi cenovnik dobavljača / Pošalji upit za cene; Obriši, Sačuvaj).
// Data: catalogData.ts (server only).
import { Trash2, Upload, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { rsd, SECTIONS, toPara, unitT, useCatalog, type CatalogItem, type Supplier } from './catalogData';
import { api, ApiError } from './session';

export type SupplierDraft = Omit<Supplier, 'id' | 'updatedAt'> & { id?: string; updatedAt?: string };
export const emptySupplier = (): SupplierDraft => ({ name: '', categories: [], archived: false });

const CAT_T = Object.fromEntries(SECTIONS.map(s => [s[3], s[1]]));
const LOGO_BG = ['#2E6B4E', '#6B4A33', '#3D5A80', '#7A5300', '#5B4B8A', '#8A3B2E'];
const logoBg = (name: string) => LOGO_BG[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % LOGO_BG.length];
const initials = (name: string) => name.split(/\s+/).map(w => w[0] ?? '').join('').slice(0, 2).toUpperCase();
const delivery = (s: Pick<Supplier, 'delivery' | 'freeFrom'>) =>
  s.delivery === undefined ? '' : s.delivery === 0 ? 'besplatna' : `${rsd(s.delivery)} RSD${s.freeFrom ? `, besplatno od ${rsd(s.freeFrom)}` : ''}`;
const pricedBy = (items: CatalogItem[], id: string) => items.filter(i => !i.archived && i.supplierPrices.some(p => p.supplierId === id));

function Logo({ s, size }: { s: Pick<Supplier, 'name'>; size: 48 | 72 }) {
  return <span aria-hidden="true" style={{ background: logoBg(s.name || '?') }}
    className={cn('flex flex-none items-center justify-center font-bold text-white', size === 48 ? 'size-12 rounded-[10px] text-[17px]' : 'size-[72px] rounded-[14px] text-[24px]')}>{initials(s.name || '?')}</span>;
}

export function SupplierList({ q, onOpen }: { q: string; onOpen: (s: Supplier) => void }) {
  const { suppliers, items } = useCatalog();
  const ql = q.trim().toLowerCase();
  const list = suppliers.filter(s => !s.archived && (!ql || `${s.name} ${s.place ?? ''}`.toLowerCase().includes(ql))).sort((a, b) => a.name.localeCompare(b.name, 'sr'));
  if (!list.length) return (
    <div className="flex flex-col items-center gap-2.5 rounded-xl border-[1.5px] border-dashed border-[#BDB5A6] p-10 text-muted-foreground">
      <strong className="text-[16px] text-foreground">{q ? `Nema rezultata za „${q}“.` : 'Još nema dobavljača.'}</strong>
      <span className="text-[14px]">Dodaj pilanu ili prodavca okova, ili uvezi spisak.</span>
    </div>
  );
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
      {list.map(s => (
        <div key={s.id} role="button" tabIndex={0} aria-label={s.name} onClick={() => onOpen(s)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(s); } }}
          className="flex cursor-pointer flex-col gap-2.5 rounded-[10px] border border-solid border-border bg-white p-4 text-left transition-[box-shadow,border-color] hover:border-[#BDB5A6] hover:shadow-[0_4px_12px_rgba(28,27,25,0.08)] focus-visible:border-primary focus-visible:shadow-[0_0_0_3px_rgba(46,107,78,0.3)] focus-visible:outline-none">
          <div className="flex items-center gap-3"><Logo s={s} size={48} /><div className="flex min-w-0 flex-col"><strong className="text-[16px]">{s.name}</strong><span className="text-[13px] text-muted-foreground">{s.place}</span></div></div>
          {s.categories.length > 0 && <span className="flex flex-wrap gap-1">{s.categories.map(c => <Badge key={c} className="rounded-full bg-[#F2F8F4] px-[7px] py-px text-[11.5px] font-medium text-accent-ink">{CAT_T[c] ?? c}</Badge>)}</span>}
          {(s.contact || s.phone) && <span className="text-[13px] text-[#3D3A35]">{[s.contact, s.phone].filter(Boolean).join(' · ')}</span>}
          {(s.leadDays !== undefined || s.delivery !== undefined) && <span className="text-[13px] text-[#3D3A35]">{[s.leadDays !== undefined && `Rok ${s.leadDays} dana`, s.delivery !== undefined && `Dostava: ${delivery(s)}`].filter(Boolean).join(' · ')}</span>}
          <span className="border-0 border-t border-solid border-[#EFEBE4] pt-2 font-mono text-[12.5px] text-muted-foreground">{pricedBy(items, s.id).length} artikala sa cenom</span>
        </div>))}
    </div>
  );
}

function Fld({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return <Label className={cn('flex flex-col items-stretch gap-1.5 text-[13.5px] font-medium', className)}><span>{label}</span>{children}</Label>;
}
const SEC = 'flex flex-col gap-3 border-0 border-b border-solid border-[#EAE6DE] px-5 py-4';
const H3 = 'm-0 text-[13px] font-semibold tracking-[0.04em] text-muted-foreground uppercase';

export function SupplierSheet({ draft: start, picture, onClose, onSaved, onImport }: {
  draft: SupplierDraft | null; picture: (i: CatalogItem) => ReactNode;
  onClose: () => void; onSaved: (text: string, undo?: () => Promise<unknown>) => void; onImport: () => void;
}) {
  const { org, items } = useCatalog();
  const [d, setD] = useState<SupplierDraft | null>(start), [txt, setTxt] = useState<Record<string, string>>({}), [dirty, setDirty] = useState(false);
  const [ask, setAsk] = useState<'close' | 'del' | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [tried, setTried] = useState(false);
  useEffect(() => {
    setD(start); setDirty(false); setErr(''); setTried(false);
    setTxt(start ? { leadDays: start.leadDays === undefined ? '' : String(start.leadDays), delivery: start.delivery === undefined ? '' : rsd(start.delivery), freeFrom: start.freeFrom === undefined ? '' : rsd(start.freeFrom) } : {});
  }, [start]);
  if (!d) return <Sheet open={false} />;
  const edit = !!d.id;
  const up = (p: Partial<SupplierDraft>) => { setD({ ...d, ...p }); setDirty(true); };
  const close = () => (dirty ? setAsk('close') : onClose());
  const theirs = edit ? pricedBy(items, d.id!) : [];
  const dates = theirs.flatMap(i => i.supplierPrices.filter(p => p.supplierId === d.id).map(p => p.validFrom ?? '')).filter(Boolean).sort();
  const nameErr = tried && !d.name.trim() ? 'Upiši naziv.' : '';

  const save = async () => {
    setTried(true);
    if (!d.name.trim()) return;
    const num = (k: string, money: boolean) => { const t = (txt[k] ?? '').trim(); if (!t) return null; const v = money ? toPara(t) : Number(t); return Number.isFinite(v) && v >= 0 && Number.isInteger(v) ? v : NaN; };
    const lead = num('leadDays', false), del = num('delivery', true), free = num('freeFrom', true);
    if ([lead, del, free].some(v => Number.isNaN(v))) return setErr('Rok je ceo broj dana, dostava je iznos u dinarima (npr. 2500,00).');
    const body = { name: d.name.trim(), pib: d.pib || null, address: d.address || null, place: d.place || null, contact: d.contact || null, phone: d.phone || null, email: d.email || null,
      leadDays: lead, delivery: del, freeFrom: free, categories: d.categories, archived: d.archived };
    setBusy(true); setErr('');
    try {
      if (edit) {
        const before = useCatalog.getState().suppliers.find(x => x.id === d.id)!;
        const r = await api<Supplier>('PUT', `/suppliers/${d.id}`, { ...body, base: d.updatedAt });
        useCatalog.setState(s => ({ suppliers: s.suppliers.map(x => (x.id === r.id ? r : x)) }));
        onSaved(`Sačuvano: ${r.name}`, async () => {
          const { id: _i, updatedAt: _u, ...old } = before;
          const b = await api<Supplier>('PUT', `/suppliers/${r.id}`, Object.fromEntries(Object.entries({ ...Object.fromEntries(Object.keys(body).map(k => [k, null])), ...old })));
          useCatalog.setState(s => ({ suppliers: s.suppliers.map(x => (x.id === b.id ? b : x)) }));
        });
      } else {
        const r = await api<Supplier>('POST', `/organizations/${org}/suppliers`, body);
        useCatalog.setState(s => ({ suppliers: [...s.suppliers, r] }));
        onSaved(`Dodato: ${r.name}`, async () => { await api('DELETE', `/suppliers/${r.id}`); useCatalog.setState(s => ({ suppliers: s.suppliers.filter(x => x.id !== r.id) })); });
      }
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError && e.code === 'invalid_pib' ? 'PIB ima 9 cifara.' : e instanceof ApiError && e.code === 'invalid_email' ? 'E-pošta nije ispravna.'
        : e instanceof ApiError && e.status === 409 ? 'Neko je u međuvremenu izmenio ovog dobavljača. Zatvori i otvori ga ponovo.' : 'Nije sačuvano — proveri vezu i pokušaj ponovo.');
    } finally { setBusy(false); }
  };
  const remove = async (archive: boolean) => {
    setAsk(null); setBusy(true);
    try {
      if (archive) {
        const r = await api<Supplier>('PUT', `/suppliers/${d.id}`, { archived: true });
        useCatalog.setState(s => ({ suppliers: s.suppliers.map(x => (x.id === r.id ? r : x)) }));
        onSaved(`Arhivirano: ${d.name}`, async () => { const b = await api<Supplier>('PUT', `/suppliers/${r.id}`, { archived: false }); useCatalog.setState(s => ({ suppliers: s.suppliers.map(x => (x.id === b.id ? b : x)) })); });
      } else {
        await api('DELETE', `/suppliers/${d.id}`);
        useCatalog.setState(s => ({ suppliers: s.suppliers.filter(x => x.id !== d.id) }));
        onSaved(`Obrisano: ${d.name}`);
      }
      onClose();
    } catch (e) { setErr(e instanceof ApiError && e.code === 'owner_only' ? 'Brisanje može samo vlasnik radionice — arhiviraj umesto toga.' : 'Nije sačuvano — proveri vezu.'); }
    finally { setBusy(false); }
  };
  const text = (k: keyof SupplierDraft, label: string, more: Partial<React.ComponentProps<typeof Input>> = {}) =>
    <Fld label={label}><Input value={String(d[k] ?? '')} onChange={e => up({ [k]: e.target.value })} {...more} /></Fld>;
  const numT = (k: string, label: string) =>
    <Fld label={label}><Input className="font-mono" inputMode="decimal" value={txt[k] ?? ''} onChange={e => { setTxt({ ...txt, [k]: e.target.value }); setDirty(true); }} /></Fld>;

  return (
    <>
      <Sheet open onOpenChange={o => !o && close()}>
        <SheetContent side="right" showCloseButton={false} className="w-[600px] gap-0 bg-white p-0 sm:max-w-[600px]"
          onInteractOutside={e => { if (dirty) { e.preventDefault(); setAsk('close'); } }} onEscapeKeyDown={e => { if (dirty) { e.preventDefault(); setAsk('close'); } }}>
          <header className="flex items-center gap-3.5 border-0 border-b border-solid border-border px-5 pt-[18px] pb-3.5">
            <Logo s={d} size={72} />
            <div className="min-w-0 flex-1">
              <SheetDescription className="text-[12px] font-semibold tracking-[0.06em] text-primary uppercase">{edit ? 'Dobavljač · izmena' : 'Dodavanje'}</SheetDescription>
              <SheetTitle className="mt-0.5 text-[20px] font-semibold">{edit ? d.name || 'Bez naziva' : 'Novi dobavljač'}</SheetTitle>
            </div>
            <Button variant="ghost" size="icon" aria-label="Zatvori" onClick={close}><X /></Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {err && <p role="alert" className="m-0 border-0 border-b border-solid border-[#F0B08C] bg-[#FBE3D3] px-5 py-2.5 text-[13.5px] text-[#7C2D0A]">{err}</p>}
            <div className={SEC}>
              <h3 className={H3}>Podaci</h3>
              <div className="grid grid-cols-2 gap-3">
                <Fld label="Naziv *"><Input value={d.name} onChange={e => up({ name: e.target.value })} aria-invalid={!!nameErr || undefined} />{nameErr && <span className="text-[12.5px] font-normal text-destructive">{nameErr}</span>}</Fld>
                {text('place', 'Mesto')}
                {text('contact', 'Kontakt osoba')}{text('phone', 'Telefon', { type: 'tel' })}
                {text('email', 'E-pošta (upiti i porudžbine)', { type: 'email' })}{numT('leadDays', 'Rok isporuke (dana)')}
                {text('pib', 'PIB', { inputMode: 'numeric', className: 'font-mono' })}{text('address', 'Adresa')}
              </div>
              <div className="grid grid-cols-2 gap-3">{numT('delivery', 'Dostava (RSD, 0 = besplatna)')}{numT('freeFrom', 'Besplatna dostava od (RSD)')}</div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[14px] font-medium">Prodaje:</span>
                {SECTIONS.map(([, t, , c]) => { const on = d.categories.includes(c); return (
                  <Button key={c} variant="outline" size="sm" aria-pressed={on} onClick={() => up({ categories: on ? d.categories.filter(x => x !== c) : [...d.categories, c] })}
                    className="h-7 rounded-full border-[#DDD8CE] px-2.5 text-[13px] font-medium aria-pressed:border-[#F2F8F4] aria-pressed:bg-[#F2F8F4] aria-pressed:text-accent-ink">{t}</Button>); })}
              </div>
            </div>
            {edit && <div className={cn(SEC, 'border-b-0')}>
              <h3 className={H3}>Njegove cene · <span className="font-normal tracking-normal normal-case">{theirs.length} artikala{dates.length ? ` · cene od ${dates[dates.length - 1].split('-').reverse().join('. ')}` : ''}</span></h3>
              {theirs.length > 0 && <div className="overflow-hidden rounded-lg border border-solid border-border">
                <Table className="text-[13.5px]"><TableBody>{theirs.slice(0, 50).map(i => { const p = i.supplierPrices.find(x => x.supplierId === d.id)!; return (
                  <TableRow key={i.id}>
                    <TableCell className="w-12 px-1.5 py-1"><span className="block h-8 w-[42px] overflow-hidden rounded bg-[#F7F5F0]">{picture(i)}</span></TableCell>
                    <TableCell className="whitespace-normal">{i.name}<div className="font-mono text-[12.5px] text-[#8A8378]">{p.code ?? i.code}</div></TableCell>
                    <TableCell className="text-right font-mono text-[12.5px] whitespace-nowrap">{rsd(p.price)} / {unitT(i.unit)}</TableCell>
                  </TableRow>); })}
                </TableBody></Table>
              </div>}
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={onImport}><Upload />Uvezi cenovnik dobavljača</Button>
                <Button variant="outline" size="sm" asChild={!!d.email} disabled={!d.email}>
                  {d.email ? <a href={`mailto:${d.email}?subject=${encodeURIComponent('Upit za cene')}`}>Pošalji upit za cene</a> : <span>Pošalji upit za cene</span>}
                </Button>
              </div>
            </div>}
          </div>
          <footer className="flex items-center gap-2 border-0 border-t border-solid border-border bg-[#FAF8F4] px-5 py-3.5">
            {edit && <Button variant="ghost" className="text-[#B42318] hover:text-[#B42318]" onClick={() => setAsk('del')} disabled={busy}><Trash2 />Obriši</Button>}
            <span className="flex-1" />
            <Button variant="outline" onClick={close}>Otkaži</Button>
            <Button onClick={() => void save()} disabled={busy}>Sačuvaj</Button>
          </footer>
        </SheetContent>
      </Sheet>
      <AlertDialog open={ask === 'close'} onOpenChange={o => !o && setAsk(null)}>
        <AlertDialogContent className="w-[420px]">
          <AlertDialogHeader><AlertDialogTitle>Odbaci izmene?</AlertDialogTitle><AlertDialogDescription>Izmene ovog dobavljača nisu sačuvane.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Nastavi izmenu</AlertDialogCancel><Button variant="destructive" onClick={() => { setAsk(null); onClose(); }}>Odbaci</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={ask === 'del'} onOpenChange={o => !o && setAsk(null)}>
        <AlertDialogContent className="w-[460px]">
          <AlertDialogHeader><AlertDialogTitle>Obrisati dobavljača?</AlertDialogTitle>
            <AlertDialogDescription>{theirs.length ? `„${d.name}“ ima cene za ${theirs.length} artikala. Arhiviraj ga umesto brisanja — cene ostaju zapisane.` : 'Dobavljač nema cene u katalogu i biće obrisan.'}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Otkaži</AlertDialogCancel>
            {theirs.length > 0 && <Button onClick={() => void remove(true)}>Arhiviraj</Button>}
            <Button variant="outline" className="border-[#F0B08C] text-[#B42318] hover:text-[#B42318]" onClick={() => void remove(false)}>Ipak obriši</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
