// Shared form fields: length input (mm/cm at the UI edge) and the element construction fields.
import { hasHingedDoors, hingeOf, hingePatch, type Element, type Hinge, type Project, type Unit } from 'engine';

const HINGES: [Hinge, string][] = [['L', 'Levo'], ['R', 'Desno'], ['LR', '2 krila'], ['none', 'Bez']];
import { useEffect, useId, useState } from 'react';
import { Tip, type HelpKey } from './help';
import { Choice, SegmentedControl } from './ui';
import { groupFront, groupOf } from './look';
import { Badge } from '@/components/ui/badge';
import { fmt, parseLength } from './labels';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';

// Tailwind classes (docs/UI_KOMPONENTE.md); the input look is the Prostor panel's, other screens pass their own via inputClass.
export const FIELD = 'flex flex-col gap-2 text-sm font-medium text-foreground'; // shadcn Label above the control
export const FIELD_INPUT = 'min-w-0 font-mono font-normal'; // measures in mono, size = shadcn Input

export function LenField({ label, value, unit, onCommit, placeholder, tip, primary, className, inputClass }: {
  label: string; value: number | undefined; unit: Unit; onCommit: (mm: number) => void; placeholder?: string; tip?: HelpKey; primary?: boolean; className?: string; inputClass?: string;
}) {
  const id = useId();
  const shown = value === undefined ? '' : fmt(value, unit);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => { const v = parseLength(text, unit); if (v !== null && v !== value) onCommit(v); else setText(shown); };
  return (
    <div className={cn(FIELD, className)}>
      <span className="inline-flex items-center"><label htmlFor={id}>{label}</label>{tip && <Tip k={tip} />}</span>
      <Input id={id} type="text" inputMode="decimal" className={cn(FIELD_INPUT, primary && 'border-primary', inputClass)} value={text} placeholder={placeholder} onChange={e => setText(e.target.value)}
        onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
    </div>
  );
}

/** Door opening side (design/Main.dc.html): Levo / Desno / 2 krila / Bez; tall units only L/R. */
export function HingeField({ el, onChange }: { el: Element; onChange: (p: Partial<Element>) => void }) {
  if (!hasHingedDoors(el)) return null;
  return (
    <div className={FIELD} role="group" aria-label="Strana otvaranja">
      <span className="inline-flex items-center">Otvaranje (gledano spreda)<Tip k="editor.hinge" align="left" /></span>
      <SegmentedControl variant="outline" className="w-full" itemClass="flex-1 font-normal" value={hingeOf(el)} onChange={h => onChange(hingePatch(el, h))}
        options={HINGES.filter(([h]) => el.kind !== 'tall' || h === 'L' || h === 'R')} />
    </div>
  );
}

/** Optional own name of an element; the label (D2) and kind stay, the name is added after them. */
export function NameField({ el, onChange, inputClass }: { el: Element; onChange: (p: Partial<Element>) => void; inputClass?: string }) {
  return (
    <label className={FIELD}>Naziv (opciono)
      <Input key={el.id} type="text" className={cn(FIELD_INPUT, inputClass)} defaultValue={el.name ?? ''} placeholder="npr. Kod prozora" maxLength={40}
        onBlur={e => { const name = e.target.value.trim() || undefined; if (name !== el.name) onChange({ name }); }}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    </label>
  );
}

/**
 * Dekor fronte of one unit (user 2026-12-02, design FronteDekori): „Kao grupa · Donji — <decor>“ follows the group picked in
 * 3D → Izgled za kupca, any other board is the unit's own decor (◆). `onChange` gets the unit patch.
 */
export function FrontDecorField({ project, el, onChange, className }: { project: Project; el: Element; onChange: (p: Partial<Element>) => void; className?: string }) {
  const group = groupOf(el), label = group[0].toUpperCase() + group.slice(1);
  const groupId = groupFront({ ...project, elements: project.elements.filter(e => e.id !== el.id || !e.ownFront) }, group) ?? el.materials.front;
  const name = (id: string) => project.materials[id]?.name ?? id;
  const boards = Object.values(project.materials).filter(m => m.kind !== 'hdf');
  // a unit whose front differs from its group without ◆ (added before 2026-12-11 with the default decor) shows as its own, so
  // „Kao grupa“ can bring it back (user: the wall L kept „its own colour“)
  const own = el.ownFront || el.materials.front !== groupId;
  return (
    <div className={FIELD}>
      <span className="inline-flex items-center gap-2">Dekor fronte{group === 'iznad' && !own && <Badge variant="secondary" className="bg-[#E2EFE6] font-normal text-[#1D4632]">grupa Iznad</Badge>}{own && <Badge variant="secondary" className="font-normal">◆ sopstveni dekor</Badge>}</span>
      <Choice label="Dekor fronte" className={className ?? 'w-full font-normal'} value={own ? el.materials.front : GROUP}
        onChange={v => onChange(v === GROUP ? { materials: { ...el.materials, front: groupId }, ownFront: undefined } : { materials: { ...el.materials, front: v }, ownFront: true })}
        options={[[GROUP, `Kao grupa · ${label} — ${name(groupId)}`] as const, ...boards.map(m => [m.id, m.name] as const)]} />
      <span className="text-xs leading-snug font-normal text-muted-foreground">{own
        ? 'Ovaj element ima svoj dekor; promena grupe ga ne menja. Ide u krojnu listu i ponudu posebno.'
        : `Prati dekor grupe ${label}${group === 'iznad' ? ' (elementi iznad gornjih)' : ''}. Promena grupe (3D → Izgled za kupca → Fronte) menja i ovaj element.`}</span>
    </div>
  );
}
const GROUP = '__group';
