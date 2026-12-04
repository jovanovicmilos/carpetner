// Projekti (design/screens/Projekti.html = Kartice, ProjektiTabela.html = Tabela; docs/TOK_PROJEKTA.md): the start screen after
// login. "Nastavi gde si stao" = the last edited project, opened on the screen it was left on; one total progress per project.
import { projectProgress, roomWalls, wallGeoms, type Project, type ProjectProgress, customerKindOf } from 'engine';
import { useState } from 'react';
import { ArrowRight, Pencil, Plus, SearchIcon, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { Link, useNavigate } from 'react-router';
import { useHelp } from './help';
import { setPref, usePref } from './prefs';
import { editedText, useProjects, type StoredProject } from './projects';
import { useQuotes } from './quotes';
import { ApiError, useSession } from './session';
import { useProject } from './store';
import { deleteProject } from './sync';
import { WorkshopHeader } from './WorkshopHeader';
import { ProjectInfoForm } from './ProjectInfoForm';

const SHAPE = ['', 'prava', 'ugaona', 'U oblik'];
const rsd = (p: number) => `${Math.round(p / 100).toLocaleString('sr-Latn')} RSD`;

/** "Kuhinja · ugaona, 3200 × 2400" under the customer: the project's name, then the walls that carry units by inner length. */
function meta(p: Project) {
  const g = wallGeoms(p.room), used = roomWalls(p.room).filter(w => p.elements.some(e => e.wallId === w.id)).map(w => g[w.id].inner);
  if (used.length === 2) used.sort((a, b) => b - a); // L: the longer wall first, as the design ("3200 × 2400")
  const shape = used.length ? `${SHAPE[used.length] ?? `${used.length} zida`}, ${used.join(' × ')}` : 'prazan prostor';
  return p.customer?.trim() ? `${p.name} · ${shape}` : shape;
}

/** Card / banner title (design 6f04c52, user: "ne koja je kuhinja, već koji je čovek ili firma kojoj se radi"): the customer with a
 *  person / company icon; no customer yet = the project name, muted, with "Dodaj kupca". */
function Title({ p, className, onAdd, dark }: { p: Project; className: string; onAdd?: () => void; dark?: boolean }) {
  const who = p.customer?.trim();
  if (!who) return (
    <div className="flex min-w-0 items-baseline gap-2">
      <span className={cn(className, 'truncate', dark ? 'text-on-dark-muted' : 'text-muted-foreground')}>{p.name || 'Bez naziva'}</span>
      {onAdd && <Button variant="link" size="none" className={cn('text-[13px] font-medium', dark && 'text-accent-on-dark')} onClick={onAdd}>Dodaj kupca</Button>}
    </div>
  );
  const firm = customerKindOf(p) === 'company';
  return (
    <span className={cn(className, 'flex min-w-0 items-center gap-2')}>
      <svg width="16" height="16" viewBox="0 0 24 24" role="img" aria-label={firm ? 'Firma' : 'Fizičko lice'} className={cn('flex-none', dark ? 'text-on-dark-muted' : 'text-muted-foreground')}>
        {firm ? <path d="M4 21V5l8-2v18M12 9h8v12M3 21h18M7.5 8h1M7.5 12h1M7.5 16h1M15.5 13h1M15.5 17h1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          : <><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>}
      </svg>
      <span className="truncate">{who}</span>
    </span>
  );
}
const isDone = (p: Project, pr: ProjectProgress) => pr.percent >= 100 || !!p.marks?.offerAccepted;
type State = 'run' | 'sent' | 'done';
const stateOf = (p: Project, pr: ProjectProgress): State => (isDone(p, pr) ? 'done' : p.marks?.offerSent ? 'sent' : 'run');
const BADGE: Record<State, [string, string]> = { done: ['Završen', 'bg-[#E4F1E6] text-[#1F5A2A]'], sent: ['Ponuda poslata', 'bg-[#FFF4D6] text-[#7A5300]'], run: ['U toku', 'bg-[#EEF3F0] text-[#1D4632]'] };
const StateBadge = ({ st }: { st: State }) => <Badge variant="neutral" className={cn('rounded-full border-0 px-[9px] text-[12px] font-semibold', BADGE[st][1])}>{BADGE[st][0]}</Badge>;
/** One total progress (user 2026-12-02: "samo ukupni progress, ne za svaku stavku"). */
const Bar = ({ pct, className }: { pct: number; className?: string }) => (
  <span className={cn('flex items-center gap-2.5', className)}>
    <Progress aria-label="Urađeno" value={pct} className={cn('h-1.5 flex-1 bg-[#EEEAE2]', pct >= 100 && '*:data-[slot=progress-indicator]:bg-ok-strong')} />
    <span className="min-w-10 text-right font-mono text-[13px] font-semibold">{pct} %</span>
  </span>
);

/** Delete for good (user 2026-11-24): only after the account password again; accounts without one type the project name; signed out it is this browser's copy only. */
function DeleteDialog({ p, onClose }: { p: Project | null; onClose: () => void }) {
  const user = useSession(s => s.session?.user);
  const [value, setValue] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const byPassword = !!user?.hasPassword, byName = !!user && !byPassword;
  const close = () => { setValue(''); setErr(''); onClose(); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p) return;
    setBusy(true); setErr('');
    try { await deleteProject(p.id, byPassword ? { password: value } : { name: value }); close(); }
    catch (x) { setErr(x instanceof ApiError && x.code === 'wrong_password' ? 'Pogrešna lozinka.' : x instanceof ApiError && x.code === 'wrong_name' ? 'Naziv se ne poklapa.' : 'Brisanje nije uspelo. Pokušaj ponovo.'); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={!!p} onOpenChange={o => { if (!o) close(); }}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Obrisati projekat „{p?.name}“?</DialogTitle>
            <DialogDescription>Projekat se briše zauvek, sa nacrtima, krojnom listom i ponudom. Ovo ne može da se vrati.</DialogDescription>
          </DialogHeader>
          {user && <div className="flex flex-col gap-2">
            <Label htmlFor="del-confirm">{byPassword ? 'Za potvrdu unesi lozinku svog naloga' : 'Za potvrdu upiši naziv projekta'}</Label>
            <Input id="del-confirm" type={byPassword ? 'password' : 'text'} autoComplete={byPassword ? 'current-password' : 'off'} autoFocus
              value={value} onChange={e => setValue(e.target.value)} placeholder={byName ? p?.name : undefined} aria-invalid={!!err || undefined} />
            {err && <p role="alert" className="m-0 text-sm text-destructive">{err}</p>}
          </div>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>Otkaži</Button>
            <Button type="submit" variant="destructive" disabled={busy || (!!user && !value.trim())}><Trash2 aria-hidden="true" />Obriši projekat</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Sort = 'edited' | 'pct' | 'name' | 'value';
type Filter = 'all' | State;

export function ProjectsPage() {
  const list = useProjects(s => s.list);
  const quotes = useQuotes(s => s.byProject);
  const current = useProject(s => s.project);
  const setProject = useProject(s => s.setProject);
  const navigate = useNavigate();
  const [help] = useHelp();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('edited');
  const [dir, setDir] = useState(1);
  const [del, setDel] = useState<Project | null>(null);
  const [edit, setEdit] = useState<Project | null>(null);
  // Kartice | Tabela (design Projekti / ProjektiTabela): the user's prefs, on the server when signed in
  const view = usePref('projekti.view') === 'tabela' ? 'tabela' : 'kartice';

  const all = Object.values(list).map(s => ({ ...s, pr: projectProgress(s.project), value: quotes[s.project.id]?.total ?? 0 }))
    .map(x => ({ ...x, st: stateOf(x.project, x.pr), meta: meta(x.project) }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const needle = q.trim().toLowerCase();
  const who = (p: Project) => p.customer?.trim() || p.name;
  const shown = all.filter(x => (filter === 'all' || x.st === filter) && (!needle || `${x.project.customer ?? ''} ${x.project.name} ${x.meta}`.toLowerCase().includes(needle)))
    .sort((a, b) => dir * (sort === 'pct' ? b.pr.percent - a.pr.percent : sort === 'name' ? who(a.project).localeCompare(who(b.project), 'sr')
      : sort === 'value' ? b.value - a.value : b.updatedAt.localeCompare(a.updatedAt)));
  const last = all[0];
  const open = (s: StoredProject) => {
    if (current?.id !== s.project.id) setProject(s.project);
    navigate(s.resume?.path ?? '/projekat');
  };
  const sortBy = (k: Sort) => () => { setDir(sort === k ? -dir : 1); setSort(k); };
  const arrow = (k: Sort) => (sort === k ? (dir > 0 ? ' ↓' : ' ↑') : '');
  // pencil left of the trash (design ProjekatNaziv): edits name / customer in a dialog, does not open the project
  const remove = (x: (typeof all)[number]) => (<>
    <Tooltip><TooltipTrigger asChild>
      <Button variant="ghost" size="icon-sm" aria-label={`Uredi naziv i kupca ${x.project.name}`} onClick={e => { e.stopPropagation(); setEdit(x.project); }} className="text-muted-foreground"><Pencil aria-hidden="true" /></Button>
    </TooltipTrigger><TooltipContent>Uredi naziv i kupca</TooltipContent></Tooltip>
    <Tooltip><TooltipTrigger asChild>
      <Button variant="ghost" size="icon-sm" aria-label={`Obriši projekat ${x.project.name}`} onClick={e => { e.stopPropagation(); setDel(x.project); }} className="text-muted-foreground hover:text-destructive"><Trash2 aria-hidden="true" /></Button>
    </TooltipTrigger><TooltipContent>Obriši projekat</TooltipContent></Tooltip>
  </>);
  const TH = 'h-auto bg-[#FAF8F4] px-3.5 py-2.5 text-[13px] font-medium text-muted-foreground';
  const sortHead = (k: Sort, t: string, right?: boolean) => (
    <TableHead scope="col" className={cn(TH, right && 'text-right')} aria-sort={sort === k ? (dir > 0 ? 'descending' : 'ascending') : undefined}>
      <Button variant={null} size="none" className="font-medium text-inherit hover:text-foreground" onClick={sortBy(k)}>{t}{arrow(k)}</Button></TableHead>
  );

  return (
    <div className={cn(help ? 'k-helpon' : 'k-helpoff', 'flex min-h-screen flex-col bg-background font-sans text-foreground')}>
      <WorkshopHeader current="Projekti" />

      <main className="mx-auto box-border flex w-full max-w-[1280px] flex-col gap-[18px] px-6 pt-7 pb-10">
        <div className="flex items-end gap-3">
          <h1 className="m-0 flex-1 text-[30px]">Projekti <span className="font-mono text-[16px] font-medium text-muted-2">{all.length}</span></h1>
          <Button asChild><Link to="/brzi-start" className="no-underline"><Plus aria-hidden="true" />Novi projekat</Link></Button>
        </div>

        {last && (
          <section aria-label="Nastavi gde si stao" className="flex items-center gap-[18px] rounded-[10px] border border-l-4 border-solid border-l-primary bg-white px-[18px] py-3.5 max-md:flex-wrap">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[12px] font-semibold tracking-[0.06em] text-primary uppercase">Nastavi gde si stao</span>
              <span className="flex min-w-0 items-baseline gap-2"><Title p={last.project} className="text-[16px] font-semibold" onAdd={() => open(last)} />
                <span className="truncate text-[14px] text-muted-foreground">{last.meta} · menjano {editedText(last.updatedAt)}</span></span>
            </div>
            <Bar pct={last.pr.percent} className="w-[220px] flex-none" />
            <Button onClick={() => open(last)} className="flex-none">Nastavi<ArrowRight aria-hidden="true" /></Button>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <Tabs value={filter} onValueChange={v => setFilter(v as Filter)}>
            <TabsList aria-label="Filter projekata" className="w-[420px] max-w-full">
              {([['all', 'Svi'], ['run', 'U toku'], ['sent', 'Ponuda poslata'], ['done', 'Završeni']] as const).map(([f, t]) => (
                <TabsTrigger key={f} value={f}>{t}<span className="font-mono text-[11.5px] opacity-70">{all.filter(x => f === 'all' || x.st === f).length}</span></TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <span className="flex-1" />
          <InputGroup className="w-[280px] max-w-full bg-white">
            <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput type="search" aria-label="Pretraga projekata" value={q} onChange={e => setQ(e.target.value)} placeholder="Traži kupca ili mesto" />
          </InputGroup>
          <Select value={sort} onValueChange={v => { setSort(v as Sort); setDir(1); }}>
            <SelectTrigger aria-label="Redosled" className="w-[200px] bg-white font-normal"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="edited">Poslednje menjano</SelectItem><SelectItem value="pct">Najviše urađeno</SelectItem><SelectItem value="name">Po kupcu</SelectItem><SelectItem value="value">Najveća vrednost</SelectItem></SelectContent>
          </Select>
          <Tabs value={view} onValueChange={v => setPref('projekti.view', v === 'tabela' ? 'tabela' : null)}>
            <TabsList aria-label="Prikaz" className="w-[200px]"><TabsTrigger value="kartice">Kartice</TabsTrigger><TabsTrigger value="tabela">Tabela</TabsTrigger></TabsList>
          </Tabs>
        </div>

        {view === 'kartice' ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(340px,100%),1fr))] gap-3.5">
            {shown.map(x => (
              // the whole card opens the project where it was left (design: no separate button)
              <article key={x.project.id} aria-label={who(x.project)} tabIndex={0} onClick={() => open(x)} onKeyDown={e => { if (e.key === 'Enter') open(x); }}
                className="flex cursor-pointer flex-col gap-3.5 rounded-xl border bg-white p-[18px] transition-[box-shadow,border-color] hover:border-line-strong hover:shadow-[0_4px_12px_rgba(28,27,25,.08)] focus-visible:outline-2 focus-visible:outline-primary">
                <div className="flex items-start gap-2.5">
                  <div className="min-w-0 flex-1">
                    <h3 className="m-0 min-w-0"><Title p={x.project} className="text-[18px]" onAdd={() => open(x)} /></h3>
                    <div className="mt-[3px] truncate text-[13.5px] text-muted-foreground">{x.meta}</div>
                  </div>
                  <StateBadge st={x.st} />
                </div>
                <Bar pct={x.pr.percent} />
                <div className="flex items-center gap-2.5 border-0 border-t border-solid border-[#EEEAE2] pt-3 text-[13px] text-muted-foreground">
                  <span>Menjano {editedText(x.updatedAt)}</span><span className="flex-1" />
                  <span className="font-mono font-semibold text-foreground">{x.value ? rsd(x.value) : '—'}</span>
                  {remove(x)}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="overflow-hidden rounded-[10px] border bg-white">
            <Table>
              <TableHeader><TableRow>
                {sortHead('name', 'Kupac')}
                <TableHead scope="col" className={TH}>Posao</TableHead>
                <TableHead scope="col" className={TH}>Status</TableHead>
                {sortHead('pct', 'Urađeno')}
                {sortHead('value', 'Vrednost', true)}
                {sortHead('edited', 'Menjano')}
                <TableHead scope="col" className={cn(TH, 'w-[130px]')}><span className="sr-only">Otvori</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {shown.map(x => (
                  <TableRow key={x.project.id} onClick={() => open(x)} className="cursor-pointer hover:bg-[#FAF8F4]">
                    <TableCell className="px-3.5 py-3"><Title p={x.project} className="text-[14px] font-semibold" onAdd={() => open(x)} /></TableCell>
                    <TableCell className="max-w-[300px] truncate px-3.5 py-3 text-muted-foreground" title={x.meta}>{x.meta}</TableCell>
                    <TableCell className="px-3.5 py-3"><StateBadge st={x.st} /></TableCell>
                    <TableCell className="w-[220px] px-3.5 py-3"><Bar pct={x.pr.percent} /></TableCell>
                    <TableCell className="px-3.5 py-3 text-right font-mono text-[13px] font-semibold whitespace-nowrap">{x.value ? rsd(x.value) : '—'}</TableCell>
                    <TableCell className="px-3.5 py-3 whitespace-nowrap text-muted-foreground">{editedText(x.updatedAt)}</TableCell>
                    <TableCell className="px-3.5 py-3 text-right whitespace-nowrap">{remove(x)}
                      <Button variant="outline" size="sm" className="ml-1" onClick={e => { e.stopPropagation(); open(x); }}>{x.st === 'done' ? 'Otvori' : 'Nastavi'}</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {!shown.length && <p className="m-0 text-[14px] text-muted-foreground">Nema projekata za ovaj filter. <Link to="/brzi-start">Napravi novi projekat</Link>.</p>}
      </main>
      <DeleteDialog p={del} onClose={() => setDel(null)} />
      <Dialog open={!!edit} onOpenChange={o => { if (!o) setEdit(null); }}>
        <DialogContent className="sm:max-w-[400px]" aria-describedby={undefined} onClick={e => e.stopPropagation()}>
          <DialogTitle className="sr-only">Uredi projekat</DialogTitle>
          {edit && <ProjectInfoForm project={edit} title="Uredi projekat" onDone={() => setEdit(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
