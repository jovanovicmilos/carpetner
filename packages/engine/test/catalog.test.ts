// Katalog i cene → PriceList (docs/ADMIN_KATALOG.md §5).
import { describe, expect, it } from 'vitest';
import { buildPriceList, catalogFromPriceList, EXAMPLE_PRICES, quote, type CatalogEntry } from '../src';
import { project } from './fixtureProject';

describe('buildPriceList', () => {
  it('the migrated example catalogue gives EXAMPLE_PRICES back, and the same quote', () => {
    const items = catalogFromPriceList(EXAMPLE_PRICES, { 'iv18-w980': 'Iverica 18 bela W980' });
    expect(items.find(i => i.role === 'sheets[iv18-w980]')).toMatchObject({ name: 'Iverica 18 bela W980', unit: 'ploca', price: 650000 });
    const { prices, missing } = buildPriceList(items);
    expect(prices).toEqual(EXAMPLE_PRICES);
    expect(missing).toEqual([]);
    expect(quote(project, prices)).toEqual(quote(project));
  });

  it('only the non-archived default of a role counts; a role without one is missing and 0', () => {
    const hinge = (price: number, more: Partial<CatalogEntry> = {}): CatalogEntry => ({ category: 'hardware', name: 'Šarka', unit: 'komplet', price, role: 'hingeSet', ...more });
    const items = [hinge(500), hinge(400, { isDefault: true, archived: true }), hinge(450, { isDefault: true }), hinge(470, { isDefault: true }),
      { category: 'edge', name: 'Kant 1', unit: 'm', price: 15000, role: 'edgingPerM[1]', isDefault: true }, { category: 'hardware', name: 'Bez cene', unit: 'kom', role: 'leg', isDefault: true }];
    const { prices, missing } = buildPriceList(items);
    expect(prices.hingeSet).toBe(450);
    expect(prices.edgingPerM).toEqual({ '1': 15000 });
    expect(prices.sheets).toEqual({});
    expect(prices.leg).toBe(0);
    expect(missing).toContain('leg');
    expect(missing).not.toContain('hingeSet');
    expect(missing).toHaveLength(22);
  });
});
