// Katalog i cene → add / edit an item (design/screens/KatalogArtikal.html, KatalogNovi.html; docs/ADMIN_KATALOG.md §3.2):
// one Sheet from the right for both. Slika (main + thumbnails + add: drop, paste, choose), Osnovno, Mere i svojstva of the
// sub-category, Cena + cene kod dobavljača, Upotreba u obračunu (role + Podrazumevano), Napomena; footer Obriši (archive
// when it has a role) / Dupliraj / Otkaži / Sačuvaj; closing with unsaved changes asks first.
import { PRICE_ROLES } from 'engine';
import { Copy, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from 'react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { groupsOf, groupTitle, mainSupplier, roleT, rsd, toPara, unitT, UNITS, useCatalog, type CatalogItem, type SectionKey, type SupplierPrice } from './catalogData';
import { Tip } from './help';
import { api, ApiError } from './session';

export type Draft = Omit<CatalogItem, 'id' | 'updatedAt' | 'isDefault' | 'archived'> & { id?: string; isDefault: boolean; archived: boolean; updatedAt?: string };

/** Fields of §4 per section (and per okov sub-category), stored in `attrs` under the import templates' keys. */
type Field = [key: string, label: string, kind: 'num' | 'text' | 'bool' | string[] | 'format' | 'dims', unit?: string];
const FIELDS: Record<SectionKey, Field[] | Record<string, Field[]>> = {
  ploce: [['debljina_mm', 'Debljina', 'num', 'mm'], ['format', 'Format ploče', 'format', 'mm'], ['povrsina', 'Površina', 'text'], ['sara', 'Šara (smer)', 'bool']],
  kant: [['debljina_mm', 'Debljina', 'num', 'mm'], ['sirina_mm', 'Širina', 'num', 'mm'], ['materijal', 'Materijal', ['ABS', 'PVC', 'melamin']]],
  okov: {
    sarka: [['ugao', 'Ugao otvaranja', 'text'], ['tip', 'Tip', ['na rub', 'polunaleganje', 'unutra']], ['usporivac', 'Usporivač', 'bool'], ['fronta', 'Za debljinu fronte', 'text']],
    vodjica: [['duzina_mm', 'Dužina', 'num', 'mm'], ['nosivost_kg', 'Nosivost', 'text'], ['izvlacenje', 'Izvlačenje', ['potpuno', 'delimično']], ['zatvaranje', 'Zatvaranje', 'text']],
    nogica: [['visina_mm', 'Visina', 'num', 'mm'], ['hod_mm', 'Hod podešavanja', 'text']],
    rucka: [['razmak_rupa_mm', 'Razmak rupa', 'num', 'mm'], ['duzina_mm', 'Dužina', 'num', 'mm'], ['boja', 'Boja / obrada', 'text']],
    mehanizam: [['za', 'Za', 'text'], ['snaga', 'Faktor snage', 'text']],
    vesaljka: [['nosivost', 'Nosivost', 'text'], ['podesivo', 'Podesivo', 'text'], ['precnik', 'Prečnik', 'text']],
  },
  repro: [['pakovanje_kom', 'Pakovanje', 'text']],
  aparati: [['mere', 'Mere Š × V × D', 'dims', 'mm'], ['nisa', 'Niša Š × V × D', 'dims', 'mm'], ['ugradni', 'Ugradni', 'bool']],
  usluge: [],
};
const FORMAT = ['duzina_mm', 'sirina_mm'], DIMS: Record<string, string[]> = { mere: ['sirina_mm', 'visina_mm', 'dubina_mm'], nisa: ['nisa_sirina_mm', 'nisa_visina_mm', 'nisa_dubina_mm'] };
const fieldsOf = (sec: SectionKey, sub = '') => { const f = FIELDS[sec]; return Array.isArray(f) ? f : f[sub] ?? []; };
const ROLES = [...Object.keys(PRICE_ROLES), 'edgingPerM[0.8]', 'edgingPerM[2]'];
const asNum = (t: string) => { const n = Number(t.trim().replace(',', '.')); return t.trim() && Number.isFinite(n) ? n : t.trim(); };
const SEC = 'flex flex-col gap-3 border-0 border-b border-solid border-[#EAE6DE] px-5 py-4';
const H3 = 'm-0 flex items-center text-[13px] font-semibold tracking-[0.04em] text-muted-foreground uppercase';

export const emptyDraft = (sec: SectionKey, category: string): Draft => ({
  category, sub: groupsOf(sec)[0]?.[0], name: '', code: '', maker: '', unit: sec === 'kant' ? 'm' : sec === 'ploce' ? 'ploca' : 'kom',
  attrs: {}, images: [], supplierPrices: [], isDefault: false, archived: false,
});

/** A picture made ready in the browser (docs/ADMIN_KATALOG.md §7): long side ≤ 2000 px, plus a 400 px WebP thumbnail. */
export async function prepare(file: File): Promise<{ data: string; thumb: string }> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Slika mora biti PNG, JPG ili WebP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Slika je veća od 5 MB.');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('Slika nije pročitana — fajl je oštećen ili nije slika.'); });
  const scaled = async (max: number, type: string) => {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('Slika nije pročitana.'))), type, 0.88));
  };
  const b64 = async (b: Blob) => { const s = new Uint8Array(await b.arrayBuffer()); let t = ''; for (let i = 0; i < s.length; i += 0x8000) t += String.fromCharCode(...s.subarray(i, i + 0x8000)); return btoa(t); };
  const big = Math.max(bmp.width, bmp.height) > 2000 ? await scaled(2000, file.type === 'image/png' ? 'image/png' : 'image/jpeg') : file;
  return { data: await b64(big), thumb: await b64(await scaled(400, 'image/webp')) };
}

function Fld({ label, children, err, className }: { label: ReactNode; children: ReactNode; err?: string; className?: string }) {
  // The label wraps its control, so the control gets the label's text as its name.
  return <Label className={cn('flex flex-col items-stretch gap-1.5 text-[13.5px] font-medium', className)}><span>{label}</span>{children}{err && <span className="text-[12.5px] font-normal text-destructive">{err}</span>}</Label>;
}

export function CatalogItemSheet({ sec, secTitle, draft: start, picture, onClose, onSaved }: {
  sec: SectionKey; secTitle: string; draft: Draft | null;
  picture: (images: string[], d: Draft, className: string) => ReactNode;
  onClose: () => void; onSaved: (text: string, undo: () => Promise<unknown>) => void;
}) {
  const { org, suppliers } = useCatalog();
  const [d, setD] = useState<Draft | null>(start), [dirty, setDirty] = useState(false), [tried, setTried] = useState(false);
  const [priceT, setPriceT] = useState(''), [ask, setAsk] = useState<'close' | 'del' | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [newSp, setNewSp] = useState<{ supplierId: string; code: string; price: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { setD(start); setDirty(false); setTried(false); setErr(''); setNewSp(null); setPriceT(start?.price === undefined ? '' : rsd(start.price)); }, [start]);
  if (!d) return <Sheet open={false} />;
  const edit = !!d.id;
  const up = (p: Partial<Draft>) => { setD({ ...d, ...p }); setDirty(true); };
  const upA = (p: Record<string, string | number | boolean | undefined>) => {
    const a = { ...d.attrs };
    for (const [k, v] of Object.entries(p)) if (v === undefined || v === '') delete a[k]; else a[k] = v;
    up({ attrs: a });
  };
  const close = () => (dirty ? setAsk('close') : onClose());
  const price = priceT.trim() ? toPara(priceT) : undefined;
  const nameErr = tried && !d.name.trim() ? 'Upiši naziv.' : '', priceErr = tried && (price === undefined || Number.isNaN(price)) ? 'Upiši cenu (npr. 690,00).' : '';

  const addFiles = async (files: Iterable<File>) => {
    setErr('');
    try {
      const ids: string[] = [];
      for (const f of files) ids.push((await api<{ id: string }>('POST', `/organizations/${org}/files`, await prepare(f))).id);
      if (ids.length) up({ images: [...d.images, ...ids].slice(0, 10) });
    } catch (e) { setErr(e instanceof ApiError ? 'Slika nije poslata — proveri vezu.' : (e as Error).message); }
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); void addFiles(e.dataTransfer.files); };
  const onPaste = (e: ClipboardEvent) => { const f = [...e.clipboardData.files].filter(x => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); void addFiles(f); } };

  const save = async () => {
    setTried(true);
    if (!d.name.trim() || price === undefined || Number.isNaN(price)) return;
    setBusy(true); setErr('');
    const body = { category: d.category, sub: d.sub || null, code: d.code || null, name: d.name.trim(), maker: d.maker || null, unit: d.unit, price, attrs: d.attrs,
      images: d.images, look: d.look ?? null, supplierPrices: d.supplierPrices, role: d.role || null, isDefault: !!d.role && d.isDefault, archived: d.archived };
    try {
      if (edit) {
        const before = useCatalog.getState().items.find(x => x.id === d.id)!;
        const r = await api<CatalogItem>('PUT', `/catalog/${d.id}`, { ...body, base: d.updatedAt });
        useCatalog.setState(s => ({ items: s.items.map(x => (x.id === r.id ? r : x)) }));
        onSaved(`Sačuvano: ${r.name}`, async () => {
          const { id: _i, updatedAt: _u, ...old } = before;
          const back = await api<CatalogItem>('PUT', `/catalog/${r.id}`, { ...old, sub: old.sub ?? null, code: old.code ?? null, maker: old.maker ?? null, role: old.role ?? null, price: old.price ?? null, look: old.look ?? null });
          useCatalog.setState(s => ({ items: s.items.map(x => (x.id === back.id ? back : x)) }));
        });
      } else {
        const r = await api<CatalogItem>('POST', `/organizations/${org}/catalog`, body);
        useCatalog.setState(s => ({ items: [...s.items, r] }));
        onSaved(`Dodato: ${r.name}`, async () => { await api('DELETE', `/catalog/${r.id}`); useCatalog.setState(s => ({ items: s.items.filter(x => x.id !== r.id) })); });
      }
      if (body.isDefault) { const { loadCatalog } = await import('./catalogData'); await loadCatalog(); } // the role's previous default changed on the server
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 409 ? 'Neko je u međuvremenu izmenio ovaj artikal. Zatvori i otvori ga ponovo.' : 'Nije sačuvano — proveri vezu i pokušaj ponovo.');
    } finally { setBusy(false); }
  };
  const remove = async (archive: boolean) => {
    setAsk(null); setBusy(true);
    try {
      const old = useCatalog.getState().items.find(x => x.id === d.id)!;
      if (archive) {
        const r = await api<CatalogItem>('PUT', `/catalog/${d.id}`, { archived: true });
        useCatalog.setState(s => ({ items: s.items.map(x => (x.id === r.id ? r : x)) }));
        onSaved(`Arhivirano: ${d.name}`, async () => { const b = await api<CatalogItem>('PUT', `/catalog/${r.id}`, { archived: false }); useCatalog.setState(s => ({ items: s.items.map(x => (x.id === b.id ? b : x)) })); });
      } else {
        await api('DELETE', `/catalog/${d.id}`);
        useCatalog.setState(s => ({ items: s.items.filter(x => x.id !== d.id) }));
        onSaved(`Obrisano: ${d.name}`, async () => {
          const { id: _i, updatedAt: _u, ...rest } = old;
          const b = await api<CatalogItem>('POST', `/organizations/${org}/catalog`, { ...rest, role: rest.role ?? null });
          useCatalog.setState(s => ({ items: [...s.items, b] }));
        });
      }
      onClose();
    } catch (e) { setErr(e instanceof ApiError && e.code === 'owner_only' ? 'Brisanje može samo vlasnik radionice — arhiviraj umesto toga.' : 'Nije sačuvano — proveri vezu.'); }
    finally { setBusy(false); }
  };
  const dup = () => { const { id: _i, updatedAt: _u, ...rest } = d; setD({ ...rest, name: `${d.name} (kopija)`, isDefault: false }); setDirty(true); };

  const fields = fieldsOf(sec, d.sub), used = mainSupplier({ ...d, id: '', updatedAt: '' } as CatalogItem);
  const supName = (id: string) => suppliers.find(s => s.id === id)?.name ?? '—';
  const roles = d.category === 'board' && d.code ? [...ROLES, `sheets[${d.code.toLowerCase()}]`] : ROLES;
  const board = d.category === 'board' || d.category === 'edge';
  const repeat = (d.look?.repeat as { w?: number; h?: number } | undefined) ?? {};

  return (
    <>
      <Sheet open onOpenChange={o => !o && close()}>
        <SheetContent side="right" showCloseButton={false} className="w-[600px] gap-0 bg-white p-0 sm:max-w-[600px]" onPaste={onPaste}
          onInteractOutside={e => { if (dirty) { e.preventDefault(); setAsk('close'); } }} onEscapeKeyDown={e => { if (dirty) { e.preventDefault(); setAsk('close'); } }}>
          <header className="flex items-start gap-3 border-0 border-b border-solid border-border px-5 pt-[18px] pb-3.5">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <SheetDescription className="text-[12px] font-semibold tracking-[0.06em] text-primary uppercase">{edit ? `${secTitle} · izmena` : 'Dodavanje'}</SheetDescription>
              <SheetTitle className="text-[20px] font-semibold">{edit ? d.name || 'Bez naziva' : `Novi artikal · ${secTitle}`}</SheetTitle>
            </div>
            <Button variant="ghost" size="icon" aria-label="Zatvori" onClick={close}><X /></Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {err && <p role="alert" className="m-0 border-0 border-b border-solid border-[#F0B08C] bg-[#FBE3D3] px-5 py-2.5 text-[13.5px] text-[#7C2D0A]">{err}</p>}
            <div className={SEC} onDragOver={e => e.preventDefault()} onDrop={onDrop}>
              <h3 className={H3}>Slika<Tip k="katalog.slika" /></h3>
              <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={e => { void addFiles(e.target.files ?? []); e.target.value = ''; }} />
              {d.images.length ? (
                <div className="flex items-start gap-3">
                  <div className="aspect-[4/3] w-[300px] flex-none overflow-hidden rounded-lg border border-solid border-border bg-[#F7F5F0]">{picture(d.images.slice(0, 1), d, 'size-full')}</div>
                  <div className="flex flex-1 flex-col gap-2">
                    <div className="flex flex-wrap gap-2">
                      {d.images.map((id, n) => (
                        <span key={id} className={cn('group relative h-12 w-16 overflow-hidden rounded-md bg-[#F7F5F0]', n === 0 ? 'border-2 border-solid border-primary' : 'border border-solid border-border')}>
                          <button type="button" aria-label={n ? `Postavi sliku ${n + 1} kao glavnu` : 'Glavna slika'} className="size-full cursor-pointer border-0 bg-transparent p-0"
                            onClick={() => n && up({ images: [id, ...d.images.filter(x => x !== id)] })}>{picture([id], d, 'size-full')}</button>
                          <Button size="icon-xs" variant="secondary" aria-label={`Ukloni sliku ${n + 1}`} className="absolute top-0.5 right-0.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                            onClick={() => up({ images: d.images.filter(x => x !== id) })}><X /></Button>
                        </span>))}
                      {d.images.length < 10 && <button type="button" aria-label="Dodaj još jednu sliku" onClick={() => file.current?.click()}
                        className="flex h-12 w-16 cursor-pointer items-center justify-center rounded-md border-[1.5px] border-dashed border-[#BDB5A6] bg-white text-muted-foreground"><Plus className="size-4" /></button>}
                    </div>
                    <p className="m-0 text-[12.5px] leading-[1.4] text-muted-foreground">{d.category === 'board' ? 'Sken dekora — ponavlja se u 3D po stvarnoj veličini.' : d.category === 'appliance' ? 'Fotografija aparata; 3D model se dodaje ispod.' : 'Fotografija na beloj podlozi — kartica pokazuje ovaj kadar.'}</p>
                    {board && <div className="grid grid-cols-2 gap-3">
                      <Fld label="Slika je u stvarnosti"><Input className="font-mono" aria-label="Stvarna veličina slike u mm" placeholder="1000 × 1500" defaultValue={repeat.w ? `${repeat.w} × ${repeat.h}` : ''}
                        onChange={e => { const m = /^\s*(\d+)\s*[×x*]\s*(\d+)\s*$/.exec(e.target.value); up({ look: { ...d.look, repeat: m ? { w: +m[1], h: +m[2] } : undefined } }); }} /></Fld>
                      <Fld label="Površina"><Input defaultValue={String(d.look?.finish ?? '')} placeholder="Mat" onChange={e => up({ look: { ...d.look, finish: e.target.value || undefined } })} /></Fld>
                    </div>}
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => file.current?.click()} className="flex h-[180px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-[#BDB5A6] bg-[#FAF8F4] font-[inherit] text-muted-foreground">
                  <ImagePlus className="size-7" aria-hidden="true" /><strong className="text-[14px] text-foreground">Prevuci sliku ovde ili klikni da izabereš</strong>
                  <span className="text-[12.5px]">Ctrl+V nalepi sliku · PNG, JPG, WebP do 5 MB</span>
                </button>
              )}
            </div>

            <div className={SEC}>
              <h3 className={H3}>Osnovno</h3>
              <Fld label="Naziv *" err={nameErr}><Input value={d.name} onChange={e => up({ name: e.target.value })} placeholder="npr. Šarka CLIP top 110° na rub" aria-invalid={!!nameErr || undefined} /></Fld>
              <div className="grid grid-cols-2 gap-3">
                <Fld label="Šifra"><Input className="font-mono" value={d.code ?? ''} onChange={e => up({ code: e.target.value })} placeholder="šifra proizvođača" /></Fld>
                <Fld label="Proizvođač"><Input value={d.maker ?? ''} onChange={e => up({ maker: e.target.value })} placeholder="Blum, EGGER…" /></Fld>
                {sec !== 'kant' && <Fld label="Podkategorija *">
                  <Select value={d.sub ?? ''} onValueChange={v => up({ sub: v })}>
                    <SelectTrigger aria-label="Podkategorija" className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>{[...new Set([...groupsOf(sec).map(g => g[0]), ...(d.sub ? [d.sub] : [])])].map(g => <SelectItem key={g} value={g}>{groupTitle(sec, g)}</SelectItem>)}</SelectContent>
                  </Select></Fld>}
                <Fld label="Jedinica *">
                  <Select value={d.unit} onValueChange={v => up({ unit: v })}>
                    <SelectTrigger aria-label="Jedinica" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{UNITS.map(u => <SelectItem key={u} value={u}>{unitT(u)}</SelectItem>)}</SelectContent>
                  </Select></Fld>
              </div>
            </div>

            {fields.length > 0 && <div className={SEC}>
              <h3 className={H3}>Mere i svojstva</h3>
              <div className="grid grid-cols-2 gap-3">{fields.map(([k, label, kind, unit]) => {
                const lab = <>{label}{unit && <span className="ml-1 font-normal text-[#8A8378]">({unit})</span>}</>;
                if (kind === 'bool' || Array.isArray(kind)) {
                  const opts = kind === 'bool' ? ['da', 'ne'] : kind, v = kind === 'bool' ? (d.attrs[k] === undefined ? '' : d.attrs[k] ? 'da' : 'ne') : String(d.attrs[k] ?? '');
                  return <Fld key={k} label={lab}><Select value={v} onValueChange={x => upA({ [k]: kind === 'bool' ? x === 'da' : x })}>
                    <SelectTrigger aria-label={label} className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>{opts.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent></Select></Fld>;
                }
                if (kind === 'format' || kind === 'dims') {
                  const keys = kind === 'format' ? FORMAT : DIMS[k], v = keys.map(x => d.attrs[x] ?? '').join(' × ');
                  return <Fld key={k} label={lab}><Input className="font-mono" aria-label={label} defaultValue={keys.some(x => d.attrs[x] !== undefined) ? v : ''} placeholder={kind === 'format' ? '2800 × 2070' : '600 × 720 × 560'}
                    onChange={e => { const n = e.target.value.split(/[×x*]/).map(s => asNum(s)); upA(Object.fromEntries(keys.map((x, j) => [x, typeof n[j] === 'number' ? n[j] : undefined]))); }} /></Fld>;
                }
                return <Fld key={k} label={lab}><Input className={kind === 'num' ? 'font-mono' : undefined} aria-label={label} value={String(d.attrs[k] ?? '')}
                  onChange={e => upA({ [k]: kind === 'num' ? asNum(e.target.value) : e.target.value })} /></Fld>;
              })}</div>
            </div>}

            <div className={SEC}>
              <h3 className={H3}>Cena</h3>
              <div className="grid grid-cols-2 gap-3">
                <Fld label="Cena po jedinici * (RSD, bez PDV-a)" err={priceErr}><Input className="text-right font-mono" inputMode="decimal" value={priceT} placeholder="0,00" aria-invalid={!!priceErr || undefined}
                  onChange={e => { setPriceT(e.target.value); setDirty(true); }} /></Fld>
                <div className="flex items-end pb-[9px] text-[12.5px] text-muted-foreground">Ova cena ulazi u obračun. Ako je cena kod dobavljača označena sa „koristi se“, ona je ovde.</div>
              </div>
              {d.supplierPrices.length > 0 && <div className="overflow-hidden rounded-lg border border-solid border-border">
                <Table className="text-[13.5px]">
                  <TableHeader className="bg-[#FAF8F4]"><TableRow><TableHead>Dobavljač</TableHead><TableHead>Njegova šifra</TableHead><TableHead className="text-right">Cena</TableHead><TableHead>Od</TableHead><TableHead /></TableRow></TableHeader>
                  <TableBody>{d.supplierPrices.map((p: SupplierPrice) => (
                    <TableRow key={p.supplierId}>
                      <TableCell>{supName(p.supplierId)}</TableCell><TableCell className="font-mono text-[12.5px]">{p.code}</TableCell>
                      <TableCell className="text-right font-mono text-[12.5px]">{rsd(p.price)}</TableCell><TableCell className="font-mono text-[12.5px]">{p.validFrom?.split('-').reverse().join('. ')}</TableCell>
                      <TableCell className="text-right">
                        {used?.supplierId === p.supplierId && <Badge className="mr-1 rounded-full bg-[#E2EFE6] px-[7px] py-px text-[11.5px] text-accent-ink">koristi se</Badge>}
                        <Button size="icon-xs" variant="ghost" aria-label={`Ukloni cenu ${supName(p.supplierId)}`} onClick={() => up({ supplierPrices: d.supplierPrices.filter(x => x !== p) })}><X /></Button>
                      </TableCell>
                    </TableRow>))}
                  </TableBody>
                </Table>
              </div>}
              {newSp ? (
                <div className="grid grid-cols-[1fr_110px_110px_auto] items-end gap-2">
                  <Fld label="Dobavljač"><Select value={newSp.supplierId} onValueChange={v => setNewSp({ ...newSp, supplierId: v })}>
                    <SelectTrigger aria-label="Dobavljač" className="w-full"><SelectValue placeholder="Izaberi" /></SelectTrigger>
                    <SelectContent>{suppliers.filter(s => !s.archived && !d.supplierPrices.some(p => p.supplierId === s.id)).map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></Fld>
                  <Fld label="Njegova šifra"><Input className="font-mono" value={newSp.code} onChange={e => setNewSp({ ...newSp, code: e.target.value })} /></Fld>
                  <Fld label="Cena"><Input className="text-right font-mono" inputMode="decimal" value={newSp.price} onChange={e => setNewSp({ ...newSp, price: e.target.value })} /></Fld>
                  <Button disabled={!newSp.supplierId || Number.isNaN(toPara(newSp.price))} onClick={() => {
                    up({ supplierPrices: [...d.supplierPrices, { supplierId: newSp.supplierId, price: toPara(newSp.price), ...(newSp.code && { code: newSp.code }), validFrom: new Date().toISOString().slice(0, 10) }] });
                    setNewSp(null);
                  }}>Dodaj</Button>
                </div>
              ) : <Button variant="outline" size="sm" className="self-start" disabled={!suppliers.length} onClick={() => setNewSp({ supplierId: '', code: '', price: '' })}><Plus />Dodaj cenu dobavljača</Button>}
            </div>

            {sec !== 'aparati' && <div className={SEC}>
              <h3 className={H3}>Upotreba u obračunu<Tip k="katalog.uloga" /></h3>
              <div className="grid grid-cols-2 items-end gap-3">
                <Fld label="Uloga u konstrukciji"><Select value={d.role ?? 'none'} onValueChange={v => up({ role: v === 'none' ? undefined : v, ...(v === 'none' && { isDefault: false }) })}>
                  <SelectTrigger aria-label="Uloga" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">— bez uloge —</SelectItem>{[...new Set([...roles, ...(d.role ? [d.role] : [])])].map(r => <SelectItem key={r} value={r}>{roleT(r)}</SelectItem>)}</SelectContent></Select></Fld>
                <label className="flex items-center gap-2.5 pb-[7px] text-[14px]"><Switch checked={d.isDefault} disabled={!d.role} onCheckedChange={v => up({ isDefault: v })} aria-label="Podrazumevano za ovu ulogu" />Podrazumevano za ovu ulogu</label>
              </div>
              <p className="m-0 text-[13px] text-muted-foreground">{edit && d.role && d.isDefault ? `Podrazumevano za „${roleT(d.role)}“ — njegova cena ulazi u obračun.` : edit && d.role ? `Uloga „${roleT(d.role)}“, ali nije podrazumevan.` : edit ? 'Nije u upotrebi.' : ''}</p>
            </div>}

            <div className={cn(SEC, 'border-b-0')}>
              <h3 className={H3}>Napomena</h3>
              <Textarea rows={2} value={String(d.attrs.napomena ?? '')} onChange={e => upA({ napomena: e.target.value })} placeholder="Interna napomena (ne ide u ponudu)" className="min-h-0 resize-y" />
            </div>
          </div>
          <footer className="flex items-center gap-2 border-0 border-t border-solid border-border bg-[#FAF8F4] px-5 py-3.5">
            {edit && <>
              <Button variant="ghost" className="text-[#B42318] hover:text-[#B42318]" onClick={() => setAsk('del')} disabled={busy}><Trash2 />Obriši</Button>
              <Button variant="ghost" onClick={dup} disabled={busy}><Copy />Dupliraj</Button>
            </>}
            <span className="flex-1" />
            <Button variant="outline" onClick={close}>Otkaži</Button>
            <Button onClick={() => void save()} disabled={busy}>Sačuvaj</Button>
          </footer>
        </SheetContent>
      </Sheet>

      <AlertDialog open={ask === 'close'} onOpenChange={o => !o && setAsk(null)}>
        <AlertDialogContent className="w-[420px]">
          <AlertDialogHeader><AlertDialogTitle>Odbaci izmene?</AlertDialogTitle><AlertDialogDescription>Izmene ovog artikla nisu sačuvane.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Nastavi izmenu</AlertDialogCancel>
            <Button variant="destructive" onClick={() => { setAsk(null); onClose(); }}>Odbaci</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={ask === 'del'} onOpenChange={o => !o && setAsk(null)}>
        <AlertDialogContent className="w-[460px]">
          <AlertDialogHeader><AlertDialogTitle>Obrisati artikal?</AlertDialogTitle>
            <AlertDialogDescription>{d.role ? `„${d.name}“ ima ulogu u obračunu. Arhiviraj ga umesto brisanja — ostaje u starim projektima, ne nudi se za nove.` : 'Artikal nije u upotrebi i biće obrisan.'}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Otkaži</AlertDialogCancel>
            {d.role && <Button onClick={() => void remove(true)}>Arhiviraj</Button>}
            <Button variant="outline" className="border-[#F0B08C] text-[#B42318] hover:text-[#B42318]" onClick={() => void remove(false)}>Ipak obriši</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
