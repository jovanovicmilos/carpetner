import { describe, expect, it } from 'vitest';
import { project } from './fixtureProject';
import { layoutWarnings, planDimensions, PRESETS, setWallLength, type Project } from '../src';

describe('planDimensions (Kote)', () => {
  const { chains, clearances } = planDimensions(project);
  const widths = (id: string) => { const s = chains.find(c => c.wallId === id)!.stops; return s.slice(1).map((v, i) => v - s[i]); };

  it('chains the unit widths on walls with units, the openings elsewhere', () => {
    expect(widths('A')).toEqual([1100, 800, 600, 600, 100]);
    expect(chains.find(c => c.wallId === 'A')!.items).toEqual(['D1', 'D2', 'D3', 'D4', 'F', undefined]);
    expect(widths('B')).toEqual([600, 600, 600, 600]); // V1, D6, D5, then the free part behind the corner
    expect(chains.find(c => c.wallId === 'D')).toMatchObject({ of: 'openings', stops: [0, 400, 1300, 3200] });
    expect(chains.find(c => c.wallId === 'C')).toMatchObject({ of: 'units', stops: [0, 800, 1600, 2400], items: [undefined, 'RAD', undefined, undefined] }); // wall obstacles chain like units, free space around them shows
  });

  it('a fridge next to the units shows the free space between them; obstacles high on the wall do not', () => {
    const p: Project = { ...project, room: { ...project.room, obstacles: [
      { id: 'FR', kind: 'other', label: 'Frižider 60 × 186', wallId: 'C', offset: 1750, width: 600, depth: 660, height: 1860, side: 1 },
      { id: 'BOJ', kind: 'other', label: 'bojler', wallId: 'D', offset: 2000, width: 500, depth: 450, elevation: 1500, side: 1 },
    ] } };
    const c = planDimensions(p).chains;
    expect(c.find(x => x.wallId === 'C')).toMatchObject({ stops: [0, 1750, 2350, 2400], items: [undefined, 'FR', undefined, undefined] }); // 1750 free, fridge, 50 to the corner
    expect(c.find(x => x.wallId === 'D')).toMatchObject({ of: 'openings', stops: [0, 400, 1300, 3200] });
  });

  it('with the lower units hidden the chain measures the wall + tall units and the gaps between them, no passages (design KoteGornji)', () => {
    const up = planDimensions(project, 'up'), w = (id: string) => { const s = up.chains.find(c => c.wallId === id)!.stops; return s.slice(1).map((v, i) => v - s[i]); };
    expect(w('A')).toEqual([600, 400, 1200, 600, 400]); // G1, G2, free over the sink, G3, G4
    expect(up.chains.find(c => c.wallId === 'A')!.items).toEqual(['G1', 'G2', undefined, 'G3', 'G4', undefined]);
    expect(w('B')).toEqual([600, 1800]); // V1 reaches the wall-unit zone
    expect(up.chains.find(c => c.wallId === 'C')).toMatchObject({ of: 'none' }); // the radiator (600 high) is below it
    expect(up.clearances).toEqual([]);
  });

  it('measures the passages from each run front across the room', () => {
    expect(clearances.map(c => [c.wallId, c.length, c.narrow])).toEqual([['A', 1800, false], ['B', 2600, false]]);
  });

  it('a narrow passage is a warning, never an error', () => {
    const narrow: Project = { ...project, room: setWallLength(project.room, 'B', 1400) };
    const c = planDimensions(narrow).clearances.find(x => x.wallId === 'A')!;
    expect(c).toMatchObject({ length: 800, min: PRESETS.workshop.minPassage, narrow: true }); // the minimum comes from the project's preset
    expect(layoutWarnings(narrow)).toContain('Uzak prolaz ispred D1, D2, D3, D4, F: 800 mm — preporuka najmanje 1000.');
    expect(layoutWarnings(project).some(t => t.startsWith('Uzak prolaz'))).toBe(false);
  });
});
