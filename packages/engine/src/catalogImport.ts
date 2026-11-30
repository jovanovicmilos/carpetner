// Katalog i cene import / export (docs/ADMIN_KATALOG.md §6): CSV text ↔ rows of the API's catalogue, supplier and
// supplier-price bodies. Pure; the web uses it for the Kolone / Provera steps and Izvezi, the server re-validates every row.
// Templates with example rows: fixtures/import/*.csv (same columns, same order as SECTIONS below).

export type ImportSection = 'ploce' | 'kant' | 'okov' | 'repro' | 'aparati' | 'usluge' | 'dobavljaci' | 'cenovnik';
type ColType = 'text' | 'num' | 'bool' | 'price' | 'date' | 'props' | 'cats';
/** `to`: field of the API body; `attrs.x` = attrs[x]; `attrs.*` = key=value pairs into attrs. */
interface Col { key: string; to: string; type?: ColType; required?: boolean }
interface Section { kind: 'items' | 'suppliers' | 'supplierPrices'; category?: string; unit?: string; columns: Col[] }

const c = (key: string, to: string, type: ColType = 'text', required = false): Col => ({ key, to, type, required });
const R = true;
const base = (required: boolean) => [c('sifra', 'code', 'text', required), c('naziv', 'name', 'text', R), c('proizvodjac', 'maker')];
const tail = [c('jedinica', 'unit', 'text', R), c('cena_rsd', 'price', 'price', R), c('dobavljac', 'supplier'), c('slika', 'attrs.slika')];

export const SECTIONS: Record<ImportSection, Section> = {
  ploce: { kind: 'items', category: 'board', columns: [...base(R), c('vrsta', 'sub', 'text', R), c('debljina_mm', 'attrs.debljina_mm', 'num', R),
    c('duzina_mm', 'attrs.duzina_mm', 'num', R), c('sirina_mm', 'attrs.sirina_mm', 'num', R), c('dekor_sifra', 'attrs.dekor_sifra'),
    c('povrsina', 'attrs.povrsina'), c('sara', 'attrs.sara', 'bool'), c('boja_hex', 'attrs.boja_hex'), ...tail] },
  kant: { kind: 'items', category: 'edge', columns: [...base(R), c('debljina_mm', 'attrs.debljina_mm', 'num', R), c('sirina_mm', 'attrs.sirina_mm', 'num', R),
    c('materijal', 'attrs.materijal'), c('dekor_sifra', 'attrs.dekor_sifra'), ...tail] },
  okov: { kind: 'items', category: 'hardware', columns: [...base(R), c('podkategorija', 'sub', 'text', R), c('uloga', 'role'), c('svojstva', 'attrs.*', 'props'), ...tail] },
  repro: { kind: 'items', category: 'consumable', columns: [...base(R), c('podkategorija', 'sub', 'text', R), c('pakovanje_kom', 'attrs.pakovanje_kom', 'num'), ...tail] },
  aparati: { kind: 'items', category: 'appliance', unit: 'kom', columns: [...base(false), c('vrsta', 'sub', 'text', R),
    ...['sirina_mm', 'visina_mm', 'dubina_mm'].map(k => c(k, `attrs.${k}`, 'num', R)),
    ...['nisa_sirina_mm', 'nisa_visina_mm', 'nisa_dubina_mm'].map(k => c(k, `attrs.${k}`, 'num')),
    c('ugradni', 'attrs.ugradni', 'bool'), c('cena_rsd', 'price', 'price'), c('slika', 'attrs.slika')] },
  usluge: { kind: 'items', category: 'service', columns: [c('sifra', 'code', 'text', R), c('naziv', 'name', 'text', R), c('uloga', 'role'),
    c('jedinica', 'unit', 'text', R), c('cena_rsd', 'price', 'price', R)] },
  dobavljaci: { kind: 'suppliers', columns: [c('naziv', 'name', 'text', R), c('pib', 'pib'), c('adresa', 'address'), c('mesto', 'place'),
    c('kontakt', 'contact'), c('telefon', 'phone'), c('email', 'email'), c('rok_dana', 'leadDays', 'num'), c('dostava_rsd', 'delivery', 'price'),
    c('besplatna_dostava_od_rsd', 'freeFrom', 'price'), c('kategorije', 'categories', 'cats'), c('logo', 'logo')] },
  cenovnik: { kind: 'supplierPrices', columns: [c('dobavljac', 'supplier', 'text', R), c('sifra_dobavljaca', 'supplierCode'), c('nasa_sifra', 'code'),
    c('naziv', 'name'), c('jedinica', 'unit'), c('cena_rsd', 'price', 'price', R), c('vazi_od', 'validFrom', 'date')] },
};

/** Supplier categories as written in the file ↔ catalogue categories. */
const CATS: Record<string, string> = { ploce: 'board', kant: 'edge', okov: 'hardware', repro: 'consumable', aparati: 'appliance', usluge: 'service' };
const CATS_BACK = Object.fromEntries(Object.entries(CATS).map(([k, v]) => [v, k]));

/** CSV → rows of cells. Separator `;` or `,` (the one more frequent in the header, outside quotes), quotes with "" escape, BOM, CRLF. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, '');
  const head = t.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const sep = (head.match(/;/g)?.length ?? 0) >= (head.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some(x => x.trim())) rows.push(row);
  return rows;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'dj').toLowerCase().trim().replace(/[\s-]+/g, '_');
/** English / short names a supplier's file may use. */
const ALIASES: Record<string, string> = {
  code: 'sifra', sku: 'sifra', name: 'naziv', maker: 'proizvodjac', manufacturer: 'proizvodjac', brand: 'proizvodjac', unit: 'jedinica',
  price: 'cena_rsd', cena: 'cena_rsd', supplier: 'dobavljac', image: 'slika', picture: 'slika', thickness: 'debljina_mm', debljina: 'debljina_mm',
  width: 'sirina_mm', sirina: 'sirina_mm', length: 'duzina_mm', duzina: 'duzina_mm', height: 'visina_mm', visina: 'visina_mm', depth: 'dubina_mm',
  dubina: 'dubina_mm', category: 'podkategorija', subcategory: 'podkategorija', role: 'uloga', properties: 'svojstva', type: 'vrsta',
  email: 'email', e_posta: 'email', phone: 'telefon', address: 'adresa', city: 'mesto', valid_from: 'vazi_od',
};

/** Column index → column key of the section, by header name (case, diacritics, spaces ignored); unknown headers → null (`— ne uvozi —`). */
export function autoMap(section: ImportSection, headers: string[]): (string | null)[] {
  const keys = new Set(SECTIONS[section].columns.map(x => x.key)), used = new Set<string>();
  return headers.map(h => {
    const n = norm(h), k = keys.has(n) ? n : ALIASES[n];
    if (!k || !keys.has(k) || used.has(k)) return null;
    used.add(k);
    return k;
  });
}

/** "1.240,00" / "1240,00" / "1240.5" → number; anything else → NaN. */
export function parseNumber(s: string): number {
  let t = s.trim().replace(/\s/g, '');
  if (t.includes(',') && t.includes('.')) t = t.replace(/\./g, '');
  t = t.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}
const fmtNum = (n: number) => String(n).replace('.', ',');
const fmtPrice = (para: number) => (para / 100).toFixed(2).replace('.', ',');
const label = (key: string) => key.replace(/_(mm|rsd|kom|dana)$/, '').replace(/_/g, ' ');

export interface ImportRow { line: number; data?: Record<string, unknown>; error?: string }

/** Cells → API bodies; `mapping` from autoMap (or the user's choice). Line = 1-based line in the file (header = 1). */
export function rowsToRecords(section: ImportSection, rows: string[][], mapping: (string | null)[]): ImportRow[] {
  const s = SECTIONS[section], out: ImportRow[] = [];
  const missingCol = s.columns.find(col => col.required && !mapping.includes(col.key));
  rows.slice(1).forEach((cells, i) => {
    const line = i + 2;
    if (missingCol) return void out.push({ line, error: `nedostaje kolona ${missingCol.key}` });
    const data: Record<string, unknown> = s.category ? { category: s.category, ...(s.unit && { unit: s.unit }), attrs: {} } : {};
    const set = (to: string, v: unknown) => { if (to.startsWith('attrs.')) (data.attrs as Record<string, unknown>)[to.slice(6)] = v; else data[to] = v; };
    for (const col of s.columns) {
      const at = mapping.indexOf(col.key), raw = (at >= 0 ? cells[at] ?? '' : '').trim();
      if (!raw) { if (col.required) return void out.push({ line, error: `nedostaje ${label(col.key)}` }); continue; }
      if (col.type === 'num' || col.type === 'price') {
        const n = parseNumber(raw);
        if (Number.isNaN(n) || n < 0) return void out.push({ line, error: `${label(col.key)} nije broj` });
        set(col.to, col.type === 'price' ? Math.round(n * 100) : n);
      } else if (col.type === 'bool') {
        const b = { da: true, ne: false, yes: true, no: false, '1': true, '0': false }[norm(raw)];
        if (b === undefined) return void out.push({ line, error: `${label(col.key)}: da ili ne` });
        set(col.to, b);
      } else if (col.type === 'date') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return void out.push({ line, error: `${label(col.key)}: datum GGGG-MM-DD` });
        set(col.to, raw);
      } else if (col.type === 'props') {
        for (const pair of raw.split('|')) {
          const eq = pair.indexOf('=');
          if (eq < 1) return void out.push({ line, error: `svojstva: ključ=vrednost` });
          const k = norm(pair.slice(0, eq)), v = pair.slice(eq + 1).trim(), n = parseNumber(v), b = ({ da: true, ne: false } as Record<string, boolean>)[v];
          (data.attrs as Record<string, unknown>)[k] = b ?? (Number.isNaN(n) ? v : n);
        }
      } else if (col.type === 'cats') {
        const list = raw.split('|').map(x => CATS[norm(x)]);
        if (list.some(x => !x)) return void out.push({ line, error: `kategorije: ${Object.keys(CATS).join(' | ')}` });
        set(col.to, [...new Set(list)]);
      } else set(col.to, raw);
    }
    out.push({ line, data });
  });
  return out;
}

/** API records → CSV in the template's columns (`;`, decimal comma); `supplierName` turns item.supplier ids into names when needed. */
export function recordsToCsv(section: ImportSection, records: Record<string, unknown>[]): string {
  const s = SECTIONS[section];
  const cell = (col: Col, r: Record<string, unknown>): string => {
    const attrs = (r.attrs ?? {}) as Record<string, unknown>;
    if (col.type === 'props') {
      const own = new Set(s.columns.filter(x => x.to.startsWith('attrs.') && x.to !== 'attrs.*').map(x => x.to.slice(6)));
      return Object.entries(attrs).filter(([k]) => !own.has(k)).map(([k, v]) => `${k}=${typeof v === 'boolean' ? (v ? 'da' : 'ne') : typeof v === 'number' ? fmtNum(v) : v}`).join('|');
    }
    const v = col.to.startsWith('attrs.') ? attrs[col.to.slice(6)] : r[col.to];
    if (v === undefined || v === null || v === '') return '';
    if (col.type === 'price') return fmtPrice(v as number);
    if (col.type === 'num') return fmtNum(v as number);
    if (col.type === 'bool') return v ? 'da' : 'ne';
    if (col.type === 'cats') return (v as string[]).map(x => CATS_BACK[x]).join('|');
    return String(v);
  };
  const q = (t: string) => /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  return [s.columns.map(x => x.key).join(';'), ...records.map(r => s.columns.map(col => q(cell(col, r))).join(';'))].join('\n') + '\n';
}
