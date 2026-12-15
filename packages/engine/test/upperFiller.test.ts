// Bočna maska gornja / Filer gornji (user 2026-12-15): a filler hung at the wall units' height (`elevation` set). Same part as the
// lower filler (one front strip), but it belongs to the wall units: no worktop, no plinth, layer 'up', Kote of the wall units.
import { describe, expect, it } from 'vitest';
import { generateParts, isHung, layerOf, planDimensions, plinthParts, quote, underWorktop, worktopSpans, type Element, type Project } from '../src';
import { project } from './fixtureProject';

const g4 = project.elements.find(e => e.id === 'G4')!; // wall A 2800…3200, elevation 1450
const hung = (width: number, depth: number): Element => ({ ...g4, id: 'F2', label: 'F2', kind: 'filler', offset: 3200 - width, width, depth, shelves: undefined, doors: undefined, front: undefined, interior: undefined, hinge: undefined });
const withFiller = (f: Element): Project => ({ ...project, elements: [...project.elements.map(e => e.id === 'G4' ? { ...e, width: 400 - f.width } : e), f] });

describe('upper filler / side mask', () => {
  it('is hung: layer up, not under the worktop; a lower filler stays lower', () => {
    const f = hung(19, 320), low = project.elements.find(e => e.id === 'F')!;
    expect([isHung(f), layerOf(f), underWorktop(f)]).toEqual([true, 'up', false]);
    expect([isHung(low), layerOf(low), underWorktop(low)]).toEqual([false, 'low', true]);
  });

  it('cut list: one front strip like the lower filler (H − 4 × W − 4); worktop and plinth unchanged; priced', () => {
    for (const w of [19, 100]) {
      const p = withFiller(hung(w, 320));
      expect(generateParts(p, false).filter(x => x.elementId === 'F2').map(x => `${x.name} ${x.qty} ${x.length}×${x.width} ${x.materialId}`)).toEqual([`Filer 1 716×${w - 4} ${g4.materials.front}`]); // wall units' front decor
      expect(worktopSpans(p)).toEqual(worktopSpans(project));
      expect(plinthParts(p)).toEqual(plinthParts(project));
      expect(quote(p).unpriced).toEqual([]);
    }
  });

  it('Kote of the wall units measure it; the lower chain does not', () => {
    const p = withFiller(hung(100, 320)), stops = (l: 'low' | 'up') => planDimensions(p, l).chains.find(c => c.wallId === 'A')!.stops;
    expect(stops('up').slice(-3)).toEqual([2800, 3100, 3200]); // G4 cut to 300, then the 100 filler
    expect(stops('low')).toEqual(planDimensions(project).chains.find(c => c.wallId === 'A')!.stops);
  });
});
