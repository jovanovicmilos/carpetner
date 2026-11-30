// Katalog i cene import (docs/ADMIN_KATALOG.md §6): every template in fixtures/import reads without errors and survives export → import.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { autoMap, parseCsv, parseNumber, recordsToCsv, rowsToRecords, SECTIONS, type ImportSection } from '../src';

const dir = new URL('../../../fixtures/import/', import.meta.url);
const file = (s: string) => readFileSync(new URL(`${s === 'cenovnik' ? 'cenovnik-dobavljaca' : s}.csv`, dir), 'utf8');
const read = (s: ImportSection, text: string) => { const rows = parseCsv(text); return rowsToRecords(s, rows, autoMap(s, rows[0])); };

describe('catalogue import templates', () => {
  for (const s of Object.keys(SECTIONS) as ImportSection[]) it(`${s}: every column mapped, no row errors, export → import gives the same records`, () => {
    const rows = parseCsv(file(s));
    expect(autoMap(s, rows[0])).toEqual(SECTIONS[s].columns.map(c => c.key));
    const got = read(s, file(s));
    expect(got.filter(r => r.error)).toEqual([]);
    expect(got).toHaveLength(rows.length - 1);
    const again = read(s, recordsToCsv(s, got.map(r => r.data!)));
    expect(again).toEqual(got);
  });

  it('values: prices in para, decimal comma, da/ne, key=value properties, supplier categories', () => {
    const [w980] = read('ploce', file('ploce'));
    expect(w980.data).toEqual({ category: 'board', code: 'IV18-W980', name: 'Iverica 18 bela W980', maker: 'EGGER', sub: 'iverica', unit: 'ploca', price: 695000, supplier: 'Pilana Jovanović',
      attrs: { debljina_mm: 18, duzina_mm: 2800, sirina_mm: 2070, dekor_sifra: 'W980', povrsina: 'ST2', sara: false, boja_hex: '#F5F5F1', slika: 'w980.jpg' } });
    expect(read('kant', file('kant'))[0].data!.attrs).toMatchObject({ debljina_mm: 0.8 });
    expect(read('okov', file('okov'))[0].data).toMatchObject({ role: 'hingeSet', attrs: { ugao: 110, tip: 'na-rub', usporivac: true } });
    expect(read('dobavljaci', file('dobavljaci'))[0].data).toMatchObject({ categories: ['board', 'edge', 'service'], delivery: 250000, freeFrom: 6000000 });
    expect(read('aparati', file('aparati'))[0].data).toMatchObject({ unit: 'kom', price: 6499000, attrs: { ugradni: true } });
    expect([parseNumber('1.240,00'), parseNumber('1240.5'), parseNumber('12a')]).toEqual([1240, 1240.5, NaN]);
  });

  it('a supplier file with English headers, commas and quotes; bad rows say why', () => {
    const csv = 'Code,Name,Thickness,Width,Unit,Price,Extra\nK1,"Kant ""bela""",2,22,m,"62,50",x\nK2,Kant,dva,22,m,10\nK3,Kant,2,22,,10\n';
    const got = read('kant', csv);
    expect(autoMap('kant', parseCsv(csv)[0])).toEqual(['sifra', 'naziv', 'debljina_mm', 'sirina_mm', 'jedinica', 'cena_rsd', null]);
    expect(got[0].data).toMatchObject({ code: 'K1', name: 'Kant "bela"', price: 6250, attrs: { debljina_mm: 2, sirina_mm: 22 } });
    expect(got.slice(1)).toEqual([{ line: 3, error: 'debljina nije broj' }, { line: 4, error: 'nedostaje jedinica' }]);
    expect(read('kant', 'naziv;cena_rsd\nX;1\n')).toEqual([{ line: 2, error: 'nedostaje kolona sifra' }]);
  });
});
