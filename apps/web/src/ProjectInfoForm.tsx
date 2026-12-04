// Rename a project and its customer (design ProjekatNaziv / ProjekatNazivPrazan, user 2026-12-04): one form for the project bar's
// popover and the Projekti dialog. Nothing is written before Sačuvaj / Enter; Otkaži, Esc and a click outside drop the draft.
import { customerKindOf, type Project } from 'engine';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useProjects } from './projects';
import { useProject } from './store';
import { SegmentedControl } from './ui';

const MAX = 80;
/** Trimmed, inner runs of spaces collapsed. */
export const cleanName = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Saves name / customer: the open project through the store (one undo step), another one straight into the list (sync.ts pushes it). */
export function saveProjectInfo(id: string, info: Pick<Project, 'name' | 'customer' | 'customerKind'>) {
  const apply = (p: Project): Project => ({ ...p, ...info });
  if (useProject.getState().project?.id === id) return useProject.getState().change(apply);
  useProjects.setState(s => s.list[id] ? { list: { ...s.list, [id]: { ...s.list[id], project: apply(s.list[id].project), updatedAt: new Date().toISOString() } } } : s);
}

export function ProjectInfoForm({ project, title, onDone }: { project: Project; title: string; onDone: (saved: boolean) => void }) {
  const list = useProjects(s => s.list);
  const [name, setName] = useState(project.name);
  const [cust, setCust] = useState(project.customer ?? '');
  const [kind, setKind] = useState(customerKindOf(project));
  const [touched, setTouched] = useState(false);
  const nm = cleanName(name), cu = cleanName(cust);
  const bad = !nm, changed = nm !== project.name || cu !== (project.customer ?? '') || (!!cu && kind !== customerKindOf(project));
  const dup = !bad && Object.values(list).some(e => e.project.id !== project.id && cleanName(e.project.name) === nm);
  const save = () => {
    if (bad || !changed) return;
    saveProjectInfo(project.id, { name: nm, customer: cu || undefined, customerKind: cu ? kind : undefined });
    onDone(true);
  };
  const key = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); save(); } };
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-3">
      <strong className="text-[16px]">{title}</strong>
      <label className="flex flex-col gap-1 text-[13px] font-medium">
        <span>Naziv projekta <span className="text-[12px] font-normal text-muted-foreground">obavezno</span></span>
        <Input value={name} maxLength={MAX} placeholder="npr. Kuhinja Petrović" aria-invalid={bad || undefined} onKeyDown={key}
          onChange={e => { setName(e.target.value); setTouched(true); }} className={cn(!(bad && touched) && 'aria-invalid:border-input aria-invalid:ring-0')} />
        {bad && touched && <span role="alert" className="text-[12.5px] font-normal text-destructive">Upiši naziv projekta.</span>}
        {name.length >= 60 && <span className="self-end text-[12px] font-normal text-muted-2">{name.length} / {MAX}</span>}
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-medium">
        <span>Kupac <span className="text-[12px] font-normal text-muted-foreground">ime i prezime ili naziv firme — može i kasnije</span></span>
        <Input value={cust} maxLength={MAX} placeholder="npr. Marko Petrović" onKeyDown={key} onChange={e => setCust(e.target.value)} />
      </label>
      {cu && <SegmentedControl label="Kupac je" className="w-full" itemClass="flex-1" value={kind} onChange={setKind} options={[['person', 'Fizičko lice'], ['company', 'Firma']]} />}
      {dup && <span className="rounded-md bg-[#FFF4D6] px-[9px] py-1.5 text-[12.5px] text-[#7A5300]">Već postoji projekat sa ovim nazivom — može, ali ih je lakše razlikovati po kupcu.</span>}
      <div className="flex items-center gap-2 border-0 border-t border-solid border-[#EEEAE2] pt-3">
        <span className="flex-1 text-[12px] text-muted-2">{bad ? '' : changed ? 'Nesačuvane izmene' : 'Nema izmena'}</span>
        <Button type="button" variant="outline" onClick={() => onDone(false)}>Otkaži</Button>
        <Button type="button" disabled={bad || !changed} onClick={save}>Sačuvaj</Button>
      </div>
    </div>
  );
}
