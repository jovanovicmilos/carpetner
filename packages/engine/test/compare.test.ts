import { describe, expect, it } from 'vitest';
import { project } from './fixtureProject';
import { compareSuppliers, EXAMPLE_SUPPLIERS } from '../src';

describe('supplier comparison (design/screens/Poredjenje.html)', () => {
  const c = compareSuppliers(project, EXAMPLE_SUPPLIERS);
  const rsd = (p: number | null) => (p === null ? null : p / 100);

  it('lines and totals per supplier', () => {
    expect(c.quotes.map(q => rsd(q.total))).toEqual([103290, 98460, 107040, null]);
    expect(c.quotes[1].lines!.map(rsd)).toEqual([43200, 31400, 11200, 12660, 0]);
    expect(rsd(c.best)).toBe(98460);
  });

  it('suggests a split only when it beats the best single supplier', () => {
    expect([c.split?.sheetsAt.id, c.split?.worktopsAt.id, rsd(c.split!.total), rsd(c.split!.saving)]).toEqual(["B", "C", 97860, 600]);
    const onlyAB = compareSuppliers(project, EXAMPLE_SUPPLIERS.filter(s => s.id !== 'C'));
    expect(onlyAB.split).toBeNull(); // A's worktops (29.000 + 2.500 delivery) do not beat B's 31.400
  });
});

describe('incomplete supplier price lists', () => {
  it('a supplier without a price for a used board is listed as missing and does not win', () => {
    const cheap = { id: 'X', name: 'X', updated: '', leadDays: 1, prices: { sheets: { 'iv18-w980': 100 }, edgingPerM: { '0.8': 1, '2': 1 }, cuttingPerM: 1 } };
    const c = compareSuppliers(project, [...EXAMPLE_SUPPLIERS, cheap]);
    const x = c.quotes.find(q => q.supplier.id === 'X')!;
    expect([...x.missing].sort()).toEqual(['delivery', 'hdf3', 'iv16-w980', 'iv18-u708', 'worktop']);
    expect(c.best).toBe(compareSuppliers(project, EXAMPLE_SUPPLIERS).best);
  });
});

describe('worktop decor priced per metre (Katalog i cene → Radne ploče)', () => {
  it('the chosen decor price wins over the piece price, in the quote and in the comparison', async () => {
    const { quote, EXAMPLE_PRICES, worktops, worktopMeters } = await import('../src');
    const p = { ...project, look: { ...project.look, worktop: 'kat-k203-38' } };
    const m = worktopMeters(worktops(p, 600).map(t => t.length));
    expect(m).toBeGreaterThan(0);
    const q = quote(p, { ...EXAMPLE_PRICES, worktopDecors: { 'kat-k203-38': { price: 515900, per: 'm' } } });
    const top = q.sections[0].lines.find(l => l.name.startsWith('Radna ploča'))!;
    expect([top.qty, top.amount]).toEqual([`${String(m).replace('.', ',')} m`, Math.round(m * 515900)]);
    expect(q.unpriced).not.toContain(top.name);
    // another decor in the project: the piece price as before
    expect(quote(project, { ...EXAMPLE_PRICES, worktopDecors: { 'kat-k203-38': { price: 1, per: 'm' } } }).total).toBe(quote(project).total);
    const s = { id: 'K', name: 'K', updated: '', leadDays: 1, prices: { sheets: {}, edgingPerM: {}, worktopDecors: { 'kat-k203-38': { price: 515900, per: 'm' as const } } } };
    const c = compareSuppliers(p, [s]);
    expect(c.quotes[0].lines![1]).toBe(Math.round(m * 515900) + 0);
    expect(c.quotes[0].missing).not.toContain('worktop');
  });
  it('metres go up in 0.1 m', async () => {
    const { worktopMeters } = await import('../src');
    expect(worktopMeters([2400, 1210])).toBe(3.7);
    expect(worktopMeters([3000])).toBe(3);
  });
});
