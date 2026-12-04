// Fronts in more decors (user 2026-12-02, docs/3D.md „Fronte u više dekora“): each front decor is its own board in the
// cut list, its own kant colour, its own sheet price (missing → unpriced, never a silent 0) and its own line at the pilana.
import { describe, expect, it } from 'vitest';
import { project } from './fixtureProject';
import { compareSuppliers, cutListRows, edgeTotals, mergeParts, EXAMPLE_PRICES, EXAMPLE_SUPPLIERS, generateParts, quote, sheetEstimate, type Material, type Project } from '../src';

const OAK: Material = { id: 'iv18-h1180', name: 'Iverica 18 hrast Halifax H1180', thickness: 18, kind: 'chipboard', grain: true, sheet: { l: 2800, w: 2070 } };
const CASH: Material = { id: 'iv18-u702', name: 'Iverica 18 kašmir U702', thickness: 18, kind: 'chipboard', grain: false, sheet: { l: 2800, w: 2070 } };
/** The example with the fronts of the given unit kinds in another decor. */
const withFront = (p: Project, m: Material, kinds: string[]): Project => ({
  ...p, materials: { ...p.materials, [m.id]: m },
  elements: p.elements.map(e => (kinds.includes(e.kind) ? { ...e, materials: { ...e.materials, front: m.id } } : e)),
});
const two = withFront(project, OAK, ['wall']); // gornji in oak, the rest stays U708
const three = withFront(two, CASH, ['tall']);
const front = project.elements[0].materials.front;
const bands = (p: Project) => edgeTotals(generateParts(p), p.rules, p.materials).filter(e => e.edge.thickness === p.rules.frontEdge.thickness);
const m2 = (p: Project, id: string) => sheetEstimate(generateParts(p), p.materials, p.rules).find(s => s.materialId === id)?.areaM2 ?? 0;

describe('fronts in more decors', () => {
  it('one decor: the same bands as before (one front band, named by the project rule)', () => {
    const parts = generateParts(project);
    // same meters per thickness; only the carcass band is now named by its board (user 2026-12-03)
    const strip = (x: ReturnType<typeof edgeTotals>) => x.map(({ edge, ...r }) => ({ t: edge.thickness, ...r }));
    expect(strip(edgeTotals(parts, project.rules, project.materials))).toEqual(strip(edgeTotals(parts, project.rules)));
    expect(bands(project).map(b => b.edge.material)).toEqual([project.rules.frontEdge.material]);
  });

  it('two decors: one band per decor, in its colour; the meters and board area split, nothing lost', () => {
    const b = bands(two);
    expect(b.map(x => x.edge.material).sort()).toEqual(['ABS H1180', 'ABS U708']);
    const one = bands(project)[0];
    expect(b.reduce((s, x) => s + x.meters, 0)).toBeCloseTo(one.meters, 1);
    expect(b.every(x => x.orderMeters > 0)).toBe(true); // each colour is ordered in whole meters
    expect(m2(two, OAK.id)).toBeGreaterThan(0);
    expect(m2(two, OAK.id) + m2(two, front)).toBeCloseTo(m2(project, front), 2);
  });

  it('a decor without a code gets its band by colour, not the old decor\'s', () => {
    const white: Material = { id: 'mdf19-lak-bela', name: 'MDF 19 lak mat bela', thickness: 19, kind: 'mdf', grain: false, sheet: { l: 2800, w: 2070 } };
    expect(bands(withFront(project, white, ['wall'])).map(x => x.edge.material).sort()).toEqual(['ABS U708', 'ABS lak mat bela']);
  });

  it('three decors: three bands, three front boards', () => {
    expect(bands(three).map(x => x.edge.material).sort()).toEqual(['ABS H1180', 'ABS U702', 'ABS U708']);
    expect([OAK.id, CASH.id, front].every(id => m2(three, id) > 0)).toBe(true);
  });

  it('quote: a board line per decor (— fronte), a kant line per colour, a decor without a price is flagged, never 0', () => {
    const q = quote(two, EXAMPLE_PRICES);
    const names = q.sections[0].lines.map(l => l.name);
    expect(names.filter(n => n.includes('— fronte (ploča)'))).toHaveLength(2);
    expect(names.filter(n => /^Kantovanje ABS 2 · (U708|H1180) \(sa kantom\)$/.test(n))).toHaveLength(2);
    expect(q.unpriced).toContain(OAK.name); // EXAMPLE_PRICES has no oak board
    const priced = quote(two, { ...EXAMPLE_PRICES, sheets: { ...EXAMPLE_PRICES.sheets, [OAK.id]: EXAMPLE_PRICES.sheets[front]! } });
    expect(priced.unpriced).not.toContain(OAK.name);
    // the kant lines together cost at least what one band cost (each colour rounds up to whole meters)
    const kant = (qq: typeof q) => qq.sections[0].lines.filter(l => l.name.startsWith('Kantovanje ABS 2')).reduce((s, l) => s + l.amount, 0);
    expect(kant(priced)).toBeGreaterThanOrEqual(kant(quote(project, EXAMPLE_PRICES)));
  });

  it('pilana CSV / XLSX: „Boja kanta“ names each part\'s band in its decor', () => {
    const [head, ...rows] = cutListRows(mergeParts(generateParts(two)), two.materials, 'mm', two.rules);
    const col = head.indexOf('Boja kanta'), mat = head.indexOf('Materijal');
    expect(col).toBe(head.indexOf('Kant') + 1);
    const colour = (name: string) => new Set(rows.filter(r => r[mat] === name && r[col - 1] !== '—').map(r => r[col])); // parts with a kant
    expect(colour(OAK.name)).toEqual(new Set(['ABS H1180']));
    expect(colour(two.materials[front].name)).toEqual(new Set(['ABS U708']));
    expect(colour(two.materials[project.elements[0].materials.carcass].name)).toEqual(new Set(['W980'])); // carcass band in the board's decor
  });

  it('Poređenje pilana: the new decor counts at each pilana; one without it is incomplete', () => {
    const c = compareSuppliers(two, EXAMPLE_SUPPLIERS);
    expect(c.quotes.filter(q => q.lines).every(q => q.missing.includes(OAK.id))).toBe(true);
    expect(c.best).toBeNull(); // nobody stocks the oak board → no complete offer competes
  });
});

// Carcass band in the carcass board's colour (user 2026-12-03: "korpus treba da prati boju korpusa, fronte … u boji fronte,
// a ploča je za sebe"): units on another carcass board get their own band, in the cut list, the saw-shop file and the quote.
describe('carcass edge band follows the carcass board', () => {
  const GRAFIT: Material = { id: 'iv18-u961', name: 'Iverica 18 grafit U961', thickness: 18, kind: 'chipboard', grain: false, sheet: { l: 2800, w: 2070 } };
  const g = { ...project, materials: { ...project.materials, [GRAFIT.id]: GRAFIT },
    elements: project.elements.map(e => (e.kind === 'wall' ? { ...e, materials: { ...e.materials, carcass: GRAFIT.id } } : e)) };
  const carcassBands = (p: Project) => edgeTotals(generateParts(p), p.rules, p.materials).filter(e => e.edge.thickness === p.rules.carcassEdge.thickness);

  it('one band per carcass board, named by its decor; the meters split, nothing lost', () => {
    const b = carcassBands(g);
    expect(b.map(x => x.edge.material).sort()).toEqual(['U961', 'W980']);
    expect(b.reduce((s, x) => s + x.meters, 0)).toBeCloseTo(carcassBands(project).reduce((s, x) => s + x.meters, 0), 1);
    expect(b.every(x => x.orderMeters > 0)).toBe(true);
  });

  it('rule band type stays: "ABS bela" → "ABS U961"', () => {
    const abs = { ...g, rules: { ...g.rules, carcassEdge: { ...g.rules.carcassEdge, material: 'ABS bela' } } };
    expect(carcassBands(abs).map(x => x.edge.material).sort()).toEqual(['ABS U961', 'ABS W980']);
  });

  it('saw-shop file and quote: the grafit parts carry the U961 band, the quote has a priced line per colour', () => {
    const [head, ...rows] = cutListRows(mergeParts(generateParts(g)), g.materials, 'mm', g.rules);
    const col = head.indexOf('Boja kanta'), mat = head.indexOf('Materijal');
    expect(new Set(rows.filter(r => r[mat] === GRAFIT.name && r[col - 1] !== '—').map(r => r[col]))).toEqual(new Set(['U961']));
    const q = quote(g, EXAMPLE_PRICES);
    const lines = q.sections.flatMap(s => s.lines).filter(l => /^Kantovanje ABS 0,8/.test(l.name));
    expect(lines.map(l => l.name).sort()).toEqual(['Kantovanje ABS 0,8 · U961 (sa kantom)', 'Kantovanje ABS 0,8 · W980 (sa kantom)']);
    expect(lines.every(l => l.amount > 0)).toBe(true); // priced per metre of 0,8 band, never a silent 0
  });
});
