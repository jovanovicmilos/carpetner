// Worktop on the wall (Project.worktopOnWall, user 2026-12-02): pieces, 3D, quote, no wall trim there.
import { describe, expect, it } from 'vitest';
import { accessories, EXAMPLE_PRICES, panelBoards, quote, sceneBoxes, wallPanels, worktops, worktopSpans } from '../src';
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
    expect(quote(both).sections.flatMap(s => s.lines).find(l => l.name.startsWith('Radne ploče (zid) 10'))?.qty).toBe('2');
    expect(wallPanels(both).every(z => z.thickness === 10)).toBe(true);
    expect(accessories(both).wallStripMeters).toBe(0);
  });
});

describe('corner with a small gap (user 2026-12-02: units 640 from the corner)', () => {
  const gap = { ...both, elements: both.elements.map(e => (e.wallId === 'B' ? { ...e, offset: e.offset - 40 } : e)) }; // B run ends 640 from the corner
  it('worktop B still meets PDT1 and the wall board runs into the corner', () => {
    const b = worktops(gap).find(t => t.wallId === 'B')!;
    expect([b.note, b.length]).toEqual(['ugaoni spoj sa PDT1', 1240]); // 560..1800 (units 560..1760) — closes the 40 mm
    expect(wallPanels(gap).find(z => z.wallId === 'B')!.to).toBe(2400 - 10);
    expect(worktopSpans(gap).find(t => t.wallId === 'B')).toEqual({ wallId: 'B', s: 560, e: 1800 });
  });
});

describe('a needed line without a price is flagged, never silently free (user 2026-12-02)', () => {
  it('wall board, worktop or a hinge without a price → unpriced, line kept at 0', () => {
    const q = quote(both, { ...EXAMPLE_PRICES, wallPanelPiece: 0, hingeSet: 0 });
    expect(q.unpriced).toEqual(expect.arrayContaining([expect.stringMatching(/^Radne ploče \(zid\) 10/), 'Šarka sa usporivačem + pločica']));
    expect(q.sections[1].lines.find(l => l.name.startsWith('Šarka'))?.amount).toBe(0);
    expect(quote(both).unpriced).toEqual([]);
  });
});
