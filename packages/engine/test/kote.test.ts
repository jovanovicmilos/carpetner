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
    expect(chains.find(c => c.wallId === 'C')).toMatchObject({ of: 'none', stops: [0, 2400] });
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
