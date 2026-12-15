// Corner units (docs/KONSTRUKCIJA.md "Ugaoni elementi"): blind part on the corner side, door on the open part; mask over the hole
// (base: between the unit in front and the door, 628 → 50, none at 578; wall: 50); base: stubići L.
import { describe, expect, it } from 'vitest';
import { blindFor, blindSpan, fitCorner, frontLayout, generateParts, hardware, partBoxes, quote, type Element, type Project } from '../src';
import { project } from './fixtureProject';

const one = (el: Partial<Element>): Project => {
  const base = project.elements.find(e => e.id === 'D1')!;
  return { ...project, elements: [{ ...base, ...el }] };
};
const parts = (p: Project) => generateParts(p, false).filter(x => x.name !== 'Sokla').map(x => `${x.name} ${x.qty} ${x.length}×${x.width}`);

describe('corner units', () => {
  it('blind = depth in front + front + mask 50', () => {
    expect(blindFor(560)).toBe(628);
    expect(blindFor(320)).toBe(388);
  });

  it('D1 at the wall start: blind part left, mask 50 over the outer stubić, door 469 hinged away from the corner', () => {
    const p = one({});
    expect(blindSpan(p.elements[0])).toEqual([0, 628]);
    const f = frontLayout(p.elements[0], p.rules).fronts;
    expect(f.map(x => [x.label ?? 'krilo', x.x, x.w])).toEqual([['maska', 576.5, 50], ['krilo', 629.5, 469]]);
    expect(parts(p)).toContain('Maska ugla 1 716×50');
    expect(parts(p)).toContain('Krilo 1 716×469');
  });

  it('D1 stubići: L — inner one under the door edge with its kant at the front, outer one screwed into it closing the gap', () => {
    const p = one({});
    const s = partBoxes(p, p.elements[0]).find(b => b.name === 'Stubić')!.boxes.map(b => b.slice(0, 4));
    expect(s).toEqual([[528, 628, 542, 560], [628, 646, 460, 560]]);
  });

  it('a blind part of just depth + front (578) leaves no hole: no mask', () => {
    const p = one({ blindWidth: 578 });
    expect(frontLayout(p.elements[0], p.rules).fronts.map(x => [x.label ?? 'krilo', x.x, x.w])).toEqual([['krilo', 579.5, 519]]);
    expect(parts(p).some(x => x.startsWith('Maska'))).toBe(false);
  });

  it('corner unit at the wall end (U shape, hinge L): blind part, mask and stubići on the right', () => {
    const p = one({ hinge: 'L' });
    expect(blindSpan(p.elements[0])).toEqual([472, 1100]);
    expect(frontLayout(p.elements[0], p.rules).fronts.map(x => [x.label ?? 'krilo', x.x, x.w])).toEqual([['krilo', 1.5, 469], ['maska', 473.5, 50]]);
    const s = partBoxes(p, p.elements[0]).find(b => b.name === 'Stubić')!.boxes.map(b => b.slice(0, 2));
    expect(s).toEqual([[472, 572], [454, 472]]);
  });

  it('wall corner unit: blind 388 (wall depth 320), door + mask, no stubići', () => {
    const g1 = project.elements.find(e => e.id === 'G1')!;
    const p = { ...project, elements: [{ ...g1, width: 800, blindWidth: blindFor(320), hinge: 'R' as const }] };
    expect(parts(p)).toEqual(expect.arrayContaining(['Krilo 1 716×409', 'Maska ugla 1 716×50']));
    expect(parts(p).some(x => x.startsWith('Stubić'))).toBe(false);
  });

  describe('fitCorner: placing a blind corner unit (lower or wall) puts the blind part into the nearer corner', () => {
    const g1 = project.elements.find(e => e.id === 'G1')!, d1 = project.elements.find(e => e.id === 'D1')!;
    // „Ugaoni slepi gornji“ as the library card gives it: catalog front row with its own blind 388, hinge R
    const card: Element = { ...g1, width: 800, doors: 1, hinge: 'R', front: [{ type: 'doorBlind', height: null, blindWidth: 388 }], interior: { shelves: 1, innerDrawers: 0 } };
    const withEl = (e: Element): Project => ({ ...project, elements: [...project.elements.filter(x => x.id !== 'G1'), e] });

    it('wall unit at the wall start: blind 388 = depth 320 + front + mask on the corner side, door 409 + mask, priced like any wall unit', () => {
      const e = fitCorner(card, 3200);
      expect(e).toMatchObject({ hinge: 'R', doors: 1, blindWidth: 388 });
      expect(e.front).toEqual([{ type: 'doorBlind', height: null }]); // the row keeps no width: Element → Slepi deo drives it
      expect(blindSpan(e)).toEqual([0, 388]);
      const p = withEl(e);
      expect(generateParts(p, false).filter(x => x.elementId === 'G1').map(x => `${x.name} ${x.qty} ${x.length}×${x.width}`))
        .toEqual(expect.arrayContaining(['Krilo 1 716×409', 'Maska ugla 1 716×50']));
      expect(hardware(p).find(h => h.name.startsWith('Šarka'))!.qty).toBe(hardware(project).find(h => h.name.startsWith('Šarka'))!.qty); // one door, like the plain G1
      expect(quote(p).unpriced).toEqual([]);
    });

    it('wall unit at the wall end: hinge L, blind part on the right; a wider Slepi deo narrows the door', () => {
      const e = fitCorner({ ...card, offset: 2400 }, 3200);
      expect(e.hinge).toBe('L');
      expect(blindSpan(e)).toEqual([412, 800]);
      expect(frontLayout(e, project.rules).fronts.map(x => [x.label ?? 'krilo', x.w])).toEqual([['krilo', 409], ['maska', 50]]);
      expect(frontLayout({ ...e, blindWidth: 450 }, project.rules).fronts.find(x => !x.label)!.w).toBe(347);
    });

    it('lower corner-blind: hinge R at the wall start, L at the end (the card always said R); other units unchanged', () => {
      expect(fitCorner({ ...d1, hinge: 'R' }, 3200).hinge).toBe('R');
      expect(fitCorner({ ...d1, hinge: 'R', offset: 2100 }, 3200)).toMatchObject({ hinge: 'L', blindWidth: 628 });
      const plain = project.elements.find(e => e.id === 'G2')!;
      expect(fitCorner(plain, 3200)).toBe(plain);
    });
  });
});
