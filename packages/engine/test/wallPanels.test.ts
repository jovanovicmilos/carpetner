// Worktop on the wall (Project.worktopOnWall, user 2026-12-02): pieces, 3D, quote, no wall trim there.
import { describe, expect, it } from 'vitest';
import { accessories, panelBoards, quote, sceneBoxes, wallPanels } from '../src';
import { project } from './fixtureProject';

const both = { ...project, worktopOnWall: ['A', 'B'] };

describe('worktop on the wall', () => {
  it('none unless a wall is chosen', () => {
    expect(wallPanels(project)).toEqual([]);
    expect(sceneBoxes(project).some(b => b.node.startsWith('Radna_ZP'))).toBe(false);
  });
  it('worktop top to the wall units; under the window down to the sill; over the other worktop into the corner less its panel', () => {
    const z = wallPanels(both);
    expect(z.map(x => [x.wallId, x.from, x.to, x.z0, x.z1])).toEqual([
      ['B', 600, 2400 - 10, 858, 1450], // tall unit V1 stands on 0..600; runs over PDT1 to wall A's 10 mm board
      ['A', 0, 1100, 858, 1450], ['A', 1100, 2100, 858, 1000], ['A', 2100, 3200, 858, 1450],
    ]);
    expect(wallPanels({ ...project, worktopOnWall: ['B'] })[0].to).toBe(2400); // A has none: B's runs to the corner
  });
  it('in 3D as worktop, priced as wall boards (own price), no wall trim on those walls', () => {
    expect(sceneBoxes(both).filter(b => b.node.startsWith('Radna_ZP')).map(b => b.mat)).toEqual(['radna', 'radna', 'radna', 'radna']);
    expect(panelBoards(wallPanels(both))).toBe(2);
    expect(quote(both).sections.flatMap(s => s.lines).find(l => l.name.startsWith('Zidna obloga 10'))?.qty).toBe('2');
    expect(wallPanels(both).every(z => z.thickness === 10)).toBe(true);
    expect(accessories(both).wallStripMeters).toBe(0);
  });
});
