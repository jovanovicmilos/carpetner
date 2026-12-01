import { describe, expect, it } from 'vitest';
import { project as fixtureProject, expected as fixtureExpected } from './fixtureProject';
import { ceilingOver, firstFreeOffset, stackAbove, followStacks, generateParts, hardware, fitUnderCeiling, heightToCeiling, installationHost, layoutWarnings, nextId, outletIssues, splitWall, wallGeoms, wallHeightAt, type Project } from '../src';

const project = fixtureProject;
const MSP = 'Utičnica za MSP (h 300) je u zoni mašine — preporuka: pomeriti u susedni D4 ili ostaviti iza poleđine sa izrezom.';
/** Warnings except the fixture's known dishwasher outlet (tested separately). */
const others = layoutWarnings;
const move = (id: string, offset: number): Project =>
  ({ ...project, elements: project.elements.map(e => (e.id === id ? { ...e, offset } : e)) });

describe('edit helpers', () => {
  it('followStacks: the unit on top stays on the one under it (height from its top to the ceiling, along the wall, within its width)', () => {
    const g3 = project.elements.find(e => e.id === 'G3')!, top = stackAbove(project, g3, 'G9')!;
    const p0 = { ...project, elements: [...project.elements, top] };
    const edit = (f: (e: typeof g3) => Partial<typeof g3>, id = 'G3') => followStacks(p0, { ...p0, elements: p0.elements.map(e => (e.id === id ? { ...e, ...f(e) } : e)) });
    const g9 = (p: typeof p0) => p.elements.find(e => e.id === 'G9')!;
    const ceiling = ceilingOver(p0, top)!;
    // the unit under it grows: the top one starts higher and still reaches the ceiling
    const taller = g9(edit(e => ({ height: e.height + 100 })));
    expect([taller.elevation, taller.elevation! + taller.height]).toEqual([g3.elevation! + g3.height + 100, ceiling]);
    // moved along the wall: it follows
    expect(g9(edit(e => ({ offset: e.offset - 200 }))).offset).toBe(top.offset - 200);
    // narrower is fine; wider than the unit under it is cut to its width; its bottom can't leave the top of G3
    expect(g9(edit(() => ({ width: 400 }), 'G9'))).toMatchObject({ width: 400, offset: top.offset, on: 'G3' });
    expect(g9(edit(() => ({ width: 900 }), 'G9')).width).toBe(g3.width);
    expect(g9(edit(() => ({ elevation: 1500 }), 'G9')).elevation).toBe(g3.elevation! + g3.height);
    // its own height edit wins over "to the ceiling"
    expect(g9(edit(() => ({ height: 300 }), 'G9')).height).toBe(300);
    // dragged off G3 or G3 deleted: free, stays where it is
    expect(g9(edit(() => ({ offset: 0 }), 'G9')).on).toBeUndefined();
    expect(g9(followStacks(p0, { ...p0, elements: p0.elements.filter(e => e.id !== 'G3') })).on).toBeUndefined();
  });
  it('stackAbove: a second wall unit on top up to the ceiling, lift-up front; stacked units are not an overlap', () => {
    const g1 = project.elements.find(e => e.id === 'G1')!, d1 = project.elements.find(e => e.kind !== 'wall')!;
    const top = stackAbove(project, g1, 'G9')!;
    expect(top).toMatchObject({ id: 'G9', label: 'G9', kind: 'wall', wallId: g1.wallId, offset: g1.offset, width: g1.width, depth: g1.depth,
      elevation: g1.elevation! + g1.height, height: ceilingOver(project, g1)! - g1.elevation! - g1.height, front: [{ type: 'lift', height: null }] });
    const stacked = { ...project, elements: [...project.elements, top] };
    expect(layoutWarnings(stacked)).toEqual(layoutWarnings(project)); // one above the other: no "se preklapaju"
    expect(layoutWarnings({ ...project, elements: [...project.elements, { ...top, elevation: g1.elevation! + 100 }] }).some(w => w.includes('G1 i G9 se preklapaju'))).toBe(true);
    expect(generateParts(stacked).some(p => p.elementId === 'G9' && p.name === 'Fronta kip')).toBe(true);
    expect(hardware(stacked).find(h => h.sku === 'kip-mehanizam')?.qty).toBe((hardware(project).find(h => h.sku === 'kip-mehanizam')?.qty ?? 0) + 1);
    expect(stackAbove(project, d1, 'X')).toBeNull(); // only on wall units
    expect(stackAbove(stacked, top, 'X')).toBeNull(); // nothing left under the ceiling
  });
  it('fixture: only the outlet behind the dishwasher (S1 h300 behind D3)', () => {
    expect(layoutWarnings(project)).toEqual([]);
    expect(outletIssues(project).map(i => i.text)).toEqual([MSP]);
  });

  it('detects overlaps only within the same height zone', () => {
    expect(others(move('D3', 1700))).toEqual(['D2 i D3 se preklapaju.']);
    // G1 (wall unit) above D1 is fine; moving G1 onto G2 is not.
    expect(others(move('G1', 300))).toEqual(['G1 i G2 se preklapaju.']);
  });

  it('detects units outside the wall and obstacle overlaps', () => {
    expect(others(move('F', 3150))).toEqual(['F izlazi van zida A.']); // F is 100 wide since the 1100 corner unit
    const withChimney = { ...project, room: { ...project.room, obstacles: [{ id: 'K1', wallId: 'B', kind: 'chimney' as const, offset: 700, width: 300, depth: 300 }] } };
    expect(others(withChimney)).toEqual(['Dimnjak K1 se preklapa sa D6.']);
  });

  it('sloped wall (attic): ceiling line, checks and fit', () => {
    // Wall A from 2600 at its start down to 1800 at its end.
    const sloped: Project = { ...project, room: { ...project.room, walls: project.room.walls.map(w => (w.id === 'A' ? { ...w, heightStart: 2600, heightEnd: 1800 } : w)) } };
    const g = wallGeoms(sloped.room).A;
    expect([wallHeightAt(sloped.room, g, 0), wallHeightAt(sloped.room, g, g.inner)]).toEqual([2600, 1800]);
    expect(layoutWarnings(sloped)).toEqual([
      'G3 ne staje ispod kosine (zid A): vrh 2170, plafon 1900 — fali 270 mm.',
      'G4 ne staje ispod kosine (zid A): vrh 2170, plafon 1800 — fali 370 mm.',
    ]);
    const g4 = sloped.elements.find(e => e.id === 'G4')!;
    expect(ceilingOver(sloped, g4)).toBe(1800);
    expect(fitUnderCeiling(sloped, g4)).toEqual({ height: 350 });
    expect(fitUnderCeiling(sloped, sloped.elements.find(e => e.id === 'G1')!)).toBeNull();
    // "Do plafona": the same height when it is too tall; taller when there is room; base units never.
    expect(heightToCeiling(sloped, g4)).toBe(350);
    const g1 = sloped.elements.find(e => e.id === 'G1')!;
    expect(heightToCeiling(sloped, g1)).toBe(ceilingOver(sloped, g1)! - g1.elevation!);
    expect(heightToCeiling(sloped, { ...g1, height: heightToCeiling(sloped, g1)! })).toBeNull();
    expect(heightToCeiling(sloped, sloped.elements.find(e => e.id === 'D2')!)).toBeNull();
    const v1 = project.elements.find(e => e.id === 'V1')!; // tall on legs: the legs stay under the carcass
    expect(heightToCeiling(project, v1)! + (v1.legs ?? 0)).toBe(ceilingOver(project, v1));
    // Splitting keeps the ceiling line.
    const split = splitWall(sloped, 'A');
    const [a, n] = split.room.walls.filter(w => w.id === 'A' || !project.room.walls.some(o => o.id === w.id));
    expect([a.heightStart, a.heightEnd, n.heightStart, n.heightEnd]).toEqual([2600, n.heightStart, a.heightEnd, 1800]);
    expect(layoutWarnings(split).filter(w => w.includes('kosine')).length).toBe(2);
  });

  it('finds the first free gap', () => {
    const lowerZone: [number, number] = [0, 858];
    expect(firstFreeOffset(project, 'B', 600, lowerZone)).toBe(1800); // B: V1, D6, D5 fill 0..1800
    expect(firstFreeOffset(project, 'A', 400, [1450, 2170])).toBe(1000); // between G2 and G3
    expect(firstFreeOffset(project, 'A', 99999, lowerZone)).toBeNull(); // wall full
    expect(nextId(['D1', 'D2', 'D4'], 'D')).toBe('D3');
  });

  it('installation host: element covering offset and height', () => {
    const host = (id: string) => installationHost(project, project.room.installations.find(i => i.id === id)!)?.label;
    expect(['V', 'S1', 'S2', 'S4'].map(host)).toEqual(['D2', 'D3', undefined, 'V1']);
  });
});

describe('inside corners (docs/KONSTRUKCIJA.md "Ugaoni elementi")', () => {
  it('a corner door that would hit the unit in front of the blind part is warned, with the blind width it needs', () => {
    const old = { ...project, elements: project.elements.map(e => (e.id === 'D1' ? { ...e, width: 1000, blindWidth: 400 } : e)) };
    expect(layoutWarnings(old)).toEqual(['D1: krilo udara u D5 u uglu — slepi deo treba najmanje 628 mm (sada 400).']);
    expect(layoutWarnings(project)).toEqual([]);
  });
});
