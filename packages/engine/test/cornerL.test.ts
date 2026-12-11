// Ugaoni L („Г“, user 2026-12-04; docs/KONSTRUKCIJA.md „Ugaoni L element“, design UgaoniL): Petrović with D1 as an L 900 × 900 × 560
// — parts, edges on the cutout, hardware, quote prices, worktop / plinth through the corner, checks, Brzi start (rule 7).
import { describe, expect, it } from 'vitest';
import {
  autoLayout, cutListRows, sceneBoxes, isL, partsDxf, DEFAULT_SCREW, edgeTotals, screwCount, spread, generateParts, hardware, layoutIssues, lCorner, mergeParts, plinthParts, PRESETS, quote, worktops,
  type Element, type Project,
} from '../src';
import { project } from './fixtureProject';

const d1 = project.elements.find(e => e.id === 'D1')!;
const L: Element = { ...d1, kind: 'corner-l', width: 900, armB: 900, shelves: 1, blindWidth: undefined, hinge: undefined, doors: undefined };
// Petrović round the L: wall A units after D1 move 200 back (1100 → 900); wall B has 1500 − 600 = 900 left before arm B (B ends at
// the corner, arm B = 1500…2400), so D6 goes and the oven D5 moves to 900…1500.
const withL = (el: Partial<Element> = {}): Project => ({ ...project, elements: project.elements.filter(e => e.id !== 'D6').map(e =>
  e.id === 'D1' ? { ...L, ...el } : e.id === 'D5' ? { ...e, offset: 900 } : e.wallId === 'A' && e.kind !== 'wall' && e.offset >= 1100 ? { ...e, offset: e.offset - 200 } : e) });
const lines = (p: Project) => generateParts(p, false).filter(x => x.elementId === 'D1').map(x => `${x.name} ${x.qty} ${x.length}×${x.width}${x.note ? ` · ${x.note}` : ''}`);

describe('Ugaoni L', () => {
  it('stands in the corner of walls A and B', () => {
    expect(lCorner(project.room, L)).toMatchObject({ at: 'start', angle: 90 });
  });

  it('parts per KONSTRUKCIJA: L bottom / top / shelf 882 × 882 with the cutout, no rails, 2 backs, doors 337 and 319', () => {
    expect(lines(withL())).toEqual([
      'Stranica 2 720×560',
      'Pod (L) 1 882×882 · L — izrez 322 × 322',
      'Plafon (L) 1 882×882 · L — izrez 322 × 322',
      'Fah (L) 1 882×882 · L — izrez 342 × 342 · krak 540',
      'Poleđina 1 898×716',
      'Poleđina 1 895×716 · sudara se u uglu',
      'Krilo uz bok 1 716×337 · šarke 170° · krak A',
      'Krilo na krilo 1 716×319 · šarke krilo na krilo',
    ]);
    // side door on arm B: the widths swap sides
    expect(lines(withL({ sideDoor: 'B' })).slice(-2)).toEqual(['Krilo uz bok 1 716×337 · šarke 170° · krak B', 'Krilo na krilo 1 716×319 · šarke krilo na krilo']);
    // arms of their own: 1000 × 800
    expect(lines(withL({ width: 1000, armB: 800 }))[1]).toBe('Pod (L) 1 982×782 · L — izrez 422 × 222');
  });

  it('edges: the L pieces carry the carcass band on the two cutout edges only; cut list shows „0,8 na izrezu“', () => {
    const p = withL(), parts = generateParts(p);
    // 2 × 322 (bottom) + 2 × 322 (top) + 2 × 342 (shelf) = 1972 mm of 0,8 band, rounded to 0,01 m
    expect(edgeTotals(parts.filter(x => x.lCut), p.rules)).toMatchObject([{ edge: { thickness: 0.8 }, meters: 1.97 }]);
    const rows = cutListRows(mergeParts(parts.filter(x => x.elementId === 'D1')), p.materials, 'mm', p.rules);
    const pod = rows.find(r => r[1] === 'Pod (L)')!;
    expect([pod[4], pod[5], pod[6], pod[14]]).toEqual(['882', '882', '0,8 na izrezu', 'L — izrez 322 × 322']);
  });

  it('hardware: 2 hinges 170°, 2 bi-fold hinges, 1 handle, 6 legs; no 110° hinges; priced in the quote', () => {
    const p = withL(), hw = hardware({ ...p, elements: p.elements.filter(e => e.id === 'D1') });
    const n = (sku: string) => hw.find(h => h.sku === sku)?.qty ?? 0;
    expect(n('l-sarka-170')).toBe(2);
    expect(n('l-sarka-preklop')).toBe(2);
    expect(n('sarka')).toBe(0);
    expect(n('plocica-sarke')).toBe(0);
    expect(n('rucka')).toBe(1);
    expect(n(`nogica-${d1.legs}`)).toBe(6);
    const q = quote(p), hwLines = q.sections[1].lines;
    expect(hwLines.find(l => l.name === 'Šarka 170° sa usporivačem + pločica')).toMatchObject({ qty: '2', amount: 2 * 1100 * 100 });
    expect(hwLines.find(l => l.name === 'Šarka krilo na krilo')).toMatchObject({ qty: '2', amount: 2 * 900 * 100 });
    expect(q.unpriced).toEqual([]);
  });

  it('worktop and plinth go round the inside of the L: wall B meets wall A at the corner joint, the plinth follows the inner L', () => {
    const p = withL();
    expect(worktops(p).map(t => [t.wallId, t.length, t.note])).toEqual([['A', 3000, undefined], ['B', 900, 'ugaoni spoj sa PDT1']]);
    // A runs through to B's plinth back face (560 − 50 − 18 = 492 from the corner): 3000 − 492; B (D5 at 900) butts its front face
    // at 510 from wall A: 2400 − 510 − 900; V1 on its own
    expect(plinthParts(p).map(x => x.length)).toEqual([600, 990, 2508]);
  });

  it('checks: none for the L itself in the corner; „nije u uglu“ away from it; a unit on arm B collides', () => {
    expect(layoutIssues(withL()).filter(i => i.ids.includes('D1'))).toEqual([]);
    expect(layoutIssues(withL({ offset: 300 })).map(i => i.text)).toContainEqual(expect.stringMatching(/^D1: Ugaoni L nije u uglu/));
    const p = withL(), b = p.elements.find(e => e.wallId === 'B' && e.kind !== 'wall')!;
    const corner = lCorner(p.room, L)!;
    const moved = { ...p, elements: p.elements.map(e => e.id === b.id ? { ...e, offset: corner.from === 0 ? 700 : corner.to - 700 - e.width } : e) };
    expect(layoutIssues(moved).map(i => i.text)).toContainEqual(`D1 i ${b.label} se preklapaju.`);
  });

  it('Brzi start: „Ugaoni L“ puts the L 900 in the corner and wall B starts at 900', () => {
    const materials = project.elements[0].materials;
    const r = autoLayout({ shape: 'L', a: 3600, b: 2400, dishwasher: true, fridge: false, wallUnits: false, corner: 'l' }, PRESETS.workshop, materials);
    const c = r.elements.find(e => e.kind === 'corner-l')!;
    expect(c).toMatchObject({ wallId: 'A', offset: 0, width: 900, armB: 900 });
    const onB = r.elements.filter(e => e.wallId === 'B');
    expect(Math.max(...onB.map(e => e.offset + e.width))).toBeLessThanOrEqual(2400 - 900);
  });
});

describe('Ugaoni L screws (joint screw, Petrović)', () => {
  it('L bottom and L top each into both sides', () => {
    const p = withL(), el = p.elements.find(e => e.id === 'D1')!;
    const n = (len: number) => spread(len, { ...DEFAULT_SCREW, ...p.rules.screw }).length;
    expect(p.rules.joint).toBe('screw');
    expect(screwCount(p, el)).toBe(4 * n(560));
  });
});

describe('Ugaoni L in the CNC parts DXF', () => {
  it('each L piece (bottom, top, shelf) is one 6-vertex KONTURA outline with the cutout', () => {
    const dxf = partsDxf(withL()).split('\r\n');
    // count the VERTEX entries of each KONTURA polyline
    const sizes: number[] = [];
    for (let i = 0; i < dxf.length - 3; i++) if (dxf[i] === 'POLYLINE' && dxf[i + 2] === 'KONTURA') {
      let n = 0; for (let j = i + 1; dxf[j] !== 'SEQEND'; j++) if (dxf[j] === 'VERTEX') n++;
      sizes.push(n);
    }
    expect(sizes.filter(n => n === 6)).toHaveLength(3);
  });
});

// Ugaoni L gornji (user 2026-12-08): a wall unit with arm B — Petrović G1 (wall A, corner of A and B) as an L 600 × 600 × 320.
describe('Ugaoni L gornji', () => {
  const g1 = project.elements.find(e => e.id === 'G1')!;
  const LU: Element = { ...g1, armB: 600 };
  const withLU = (el: Partial<Element> = {}): Project => ({ ...project, elements: project.elements.map(e => e.id === 'G1' ? { ...LU, ...el } : e) });
  const linesG1 = (p: Project) => generateParts(p, false).filter(x => x.elementId === 'G1').map(x => `${x.name} ${x.qty} ${x.length}×${x.width}${x.note ? ` · ${x.note}` : ''}`);

  it('is an L only with arm B; stands in the corner of walls A and B', () => {
    expect(isL(g1)).toBe(false);
    expect(isL(LU)).toBe(true);
    expect(lCorner(project.room, LU)).toMatchObject({ at: 'start', angle: 90 });
  });

  it('parts: the L pieces at depth 320, 2 backs, doors on both arms; no legs, hung on both walls', () => {
    expect(linesG1(withLU())).toEqual([
      'Stranica 2 720×320',
      'Pod (L) 1 582×582 · L — izrez 262 × 262',
      'Plafon (L) 1 582×582 · L — izrez 262 × 262',
      'Fah (L) 1 582×582 · L — izrez 282 × 282 · krak 300',
      'Poleđina 1 598×716',
      'Poleđina 1 595×716 · sudara se u uglu',
      'Krilo uz bok 1 716×277 · šarke 170° · krak A',
      'Krilo na krilo 1 716×259 · šarke krilo na krilo',
    ]);
    const p = withLU(), hw = hardware({ ...p, elements: p.elements.filter(e => e.id === 'G1') });
    const n = (sku: string) => hw.find(h => h.sku === sku)?.qty ?? 0;
    expect([n('l-sarka-170'), n('l-sarka-preklop'), n('sarka'), n('rucka'), n('vesaljka-par')]).toEqual([2, 2, 0, 1, 2]);
    expect(hw.some(h => h.sku.startsWith('nogica'))).toBe(false);
    expect(quote(p).unpriced).toEqual([]);
  });

  it('checks: none in the corner; „nije u uglu“ away from it; worktops unchanged', () => {
    expect(layoutIssues(withLU()).filter(i => i.ids.includes('G1'))).toEqual([]);
    expect(layoutIssues(withLU({ offset: 1000 })).map(i => i.text)).toContainEqual(expect.stringMatching(/^G1: Ugaoni L gornji nije u uglu/));
    expect(worktops(withLU())).toEqual(worktops(project));
  });

  it('3D handle on the bi-fold door follows Ručke i otvaranje: at the door bottom on a wall L, none with push (user 2026-12-11)', () => {
    const zs = (p: Project, id: string) => sceneBoxes(p, 38, 600, true).filter(b => b.node === id && b.mat === 'rucka')
      .map(b => [Math.min(...b.corners.map(c => c[2])), Math.max(...b.corners.map(c => c[2]))].map(Math.round));
    const g1 = withLU().elements.find(e => e.id === 'G1')!, bottom = g1.elevation! + 2; // door bottom (2 mm gap)
    expect(zs({ ...withLU(), opening: { kind: 'bar' } }, 'G1')).toEqual([[bottom + 40, bottom + 200]]);
    expect(zs({ ...withLU(), opening: { kind: 'knob' } }, 'G1')).toEqual([[bottom + 40, bottom + 60]]);
    expect(zs({ ...withLU(), opening: { kind: 'push' } }, 'G1')).toEqual([]);
    expect(zs({ ...withL(), opening: { kind: 'push' } }, 'D1')).toEqual([]); // the lower L too
    expect(zs({ ...withL(), opening: { kind: 'bar' } }, 'D1')).toEqual([[618, 778]]); // lower L: near the top, as before
  });
});
