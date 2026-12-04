// Katalog i cene (docs/ADMIN_KATALOG.md): the templates of fixtures/import imported through the API show up in the list;
// filters, table, inline price and bulk archive work against the server. Needs the local API (skipped otherwise).
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { autoMap, EXAMPLE_PRICES, parseCsv, rowsToRecords, type ImportSection } from 'engine';
import { API, apiUp, browserWith, workshopOwner } from './api';
import { example, go, stackOnG1 } from './util';

test.beforeAll(async () => { test.skip(!(await apiUp()), 'local API not running'); });

/** A fresh workshop owner whose old price list counts as moved already (step 5), so the catalogue holds only what a test puts in. */
async function owner() {
  const session = await workshopOwner();
  const auth = { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id as string;
  await fetch(`${API}/organizations/${org}/store/catalogMigrated`, { method: 'PUT', headers: auth, body: JSON.stringify({ data: { at: 'test' } }) });
  return session;
}

async function seeded() {
  const session = await owner();
  const auth = { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id as string;
  for (const s of ['dobavljaci', 'ploce', 'kant', 'okov', 'repro', 'aparati', 'usluge'] as ImportSection[]) {
    const t = parseCsv(readFileSync(new URL(`../../../fixtures/import/${s}.csv`, import.meta.url), 'utf8'));
    const r = await fetch(`${API}/organizations/${org}/import`, { method: 'POST', headers: auth, body: JSON.stringify({ section: s, apply: true, rows: rowsToRecords(s, t, autoMap(s, t[0])) }) });
    expect(r.status).toBe(200);
  }
  return { session, org, auth };
}

test('Okov: palette by group, warning for roles without a default, filters, table price, bulk archive', async ({ browser }) => {
  const { session, org, auth } = await seeded();
  const page = await browserWith(browser, session, {}, '/admin/katalog/okov');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Okov');
  await expect(page.getByRole('heading', { name: /Šarke/ })).toBeVisible();
  await expect(page.getByText('Šarka CLIP top BLUMOTION 110° na rub + pločica')).toBeVisible();
  await expect(page.getByText('690,00')).toBeVisible();
  await expect(page.getByText(/Nema podrazumevanog artikla za: .*Šarka \(komplet\)/)).toBeVisible(); // imported items are not defaults yet
  await expect(page.getByRole('navigation', { name: 'Radionica' }).getByRole('link', { name: /Okov\s*4/ })).toBeVisible();

  await page.getByRole('button', { name: /^Ručke/ }).click();
  await expect(page.getByText('Ručka šipka 128 crna mat')).toBeVisible();
  await expect(page.getByText('Nogica 100 mm podesiva')).toBeHidden();
  await page.getByRole('button', { name: /^Sve/ }).click();
  await page.getByRole('searchbox', { name: 'Pretraga' }).fill('versalite');
  await expect(page.getByText('Klizači Versalite H45 500 soft close')).toBeVisible();
  await expect(page.getByText('Ručka šipka 128 crna mat')).toBeHidden();
  await page.getByRole('searchbox', { name: 'Pretraga' }).fill('');

  // Table: price typed inline is saved on the server.
  await page.getByRole('tab', { name: 'Tabela' }).click();
  const price = page.getByRole('textbox', { name: 'Cena Nogica 100 mm podesiva' });
  await price.fill('52,50');
  await price.press('Enter');
  await expect.poll(async () => (await fetch(`${API}/organizations/${org}/catalog?category=hardware`, { headers: auth }).then(r => r.json()))
    .find((i: { code: string }) => i.code === 'NOG-100').price).toBe(5250);

  // Bulk: two selected → archived, gone from Aktivni, listed under Arhivirano.
  await page.getByRole('checkbox', { name: 'Izaberi Nogica 100 mm podesiva' }).click();
  await page.getByRole('checkbox', { name: 'Izaberi Ručka šipka 128 crna mat' }).click();
  const bar = page.getByRole('toolbar', { name: 'Izabrani artikli' });
  await expect(bar).toContainText('2 izabrano');
  await bar.getByRole('button', { name: 'Arhiviraj' }).click();
  await expect(bar).toBeHidden();
  await expect(page.getByRole('cell', { name: /^Nogica 100 mm podesiva/ })).toBeHidden();
  await page.getByRole('button', { name: 'Arhivirano' }).click();
  await expect(page.getByRole('cell', { name: /^Nogica 100 mm podesiva/ })).toBeVisible();

  // Back from the archive in Paleta, also for a default item (its badges must not cover the checkbox).
  await fetch(`${API}/organizations/${org}/catalog?category=hardware&archived=1`, { headers: auth }).then(r => r.json()).then((l: { id: string; code: string }[]) =>
    fetch(`${API}/catalog/${l.find(i => i.code === 'NOG-100')!.id}`, { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'leg', isDefault: true }) }));
  await page.reload();
  await page.getByRole('button', { name: 'Arhivirano' }).click();
  await page.getByRole('tab', { name: 'Paleta' }).click();
  await expect(page.getByRole('button', { name: 'Nogica 100 mm podesiva' }).getByText('Podrazumevano')).toBeVisible();
  await page.getByRole('button', { name: 'Nogica 100 mm podesiva' }).hover();
  await page.getByRole('checkbox', { name: 'Izaberi Nogica 100 mm podesiva' }).click();
  await bar.getByRole('button', { name: 'Vrati iz arhive' }).click();
  await expect(page.getByRole('button', { name: 'Nogica 100 mm podesiva' })).toBeHidden();
  await page.getByRole('button', { name: 'Aktivni' }).click();
  await expect(page.getByRole('button', { name: 'Nogica 100 mm podesiva' })).toBeVisible();
});

test('item sheet: add with a picture, edit price, make it the default, delete and undo', async ({ browser }) => {
  const { session, org, auth } = await seeded();
  const page = await browserWith(browser, session, {}, '/admin/katalog/okov');
  const items = () => fetch(`${API}/organizations/${org}/catalog?archived=1&category=hardware`, { headers: auth }).then(r => r.json()) as Promise<{ name: string; price: number; images: string[]; isDefault: boolean; role?: string }[]>;
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Novi artikal · Okov' });
  await sheet.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(sheet.getByText('Upiši naziv.')).toBeVisible();
  await sheet.getByLabel('Naziv *').fill('Šarka test 95°');
  await sheet.getByLabel('Cena po jedinici * (RSD, bez PDV-a)').fill('512,40');
  await sheet.getByLabel('Ugao otvaranja').fill('95');
  // A 2×2 PNG: resized / thumbnailed in the browser, uploaded, shown on the card.
  const chunk = (type: string, data: Buffer) => { const b = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(b)); return Buffer.concat([len, b, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(2, 4); ihdr[8] = 8; ihdr[9] = 2;
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from([0, 200, 60, 20, 200, 60, 20, 0, 40, 120, 80, 40, 120, 80]))), chunk('IEND', Buffer.alloc(0))]);
  await sheet.locator('input[type=file]').setInputFiles({ name: 'sarka.png', mimeType: 'image/png', buffer: png });
  await expect(sheet.getByRole('button', { name: 'Glavna slika' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByRole('status')).toContainText('Dodato: Šarka test 95°');
  await expect(page.getByRole('button', { name: 'Šarka test 95°' }).locator('img')).toBeVisible();
  await expect.poll(async () => (await items()).find(i => i.name === 'Šarka test 95°')).toMatchObject({ price: 51240, images: [expect.any(String)] });

  // Edit: role hingeSet + Podrazumevano → the warning no longer names the hinge.
  await page.getByRole('button', { name: 'Šarka test 95°' }).click();
  const edit = page.getByRole('dialog', { name: 'Šarka test 95°' });
  if (process.env.SHOT) { await expect(edit).toBeVisible(); await page.waitForTimeout(600); await page.screenshot({ path: process.env.SHOT }); }
  await edit.getByRole('combobox', { name: 'Uloga' }).click();
  await page.getByRole('option', { name: 'Šarka (komplet)' }).click();
  await edit.getByRole('switch', { name: 'Podrazumevano za ovu ulogu' }).click();
  await edit.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByText(/Nema podrazumevanog artikla za: .*Klizači/)).toBeVisible();
  await expect(page.getByText(/Nema podrazumevanog artikla za: .*Šarka \(komplet\)/)).toBeHidden();

  // Unsaved changes ask before closing.
  await page.getByRole('button', { name: 'Šarka test 95°' }).click();
  await edit.getByLabel('Naziv *').fill('Promenjeno');
  await page.getByRole('dialog', { name: 'Promenjeno' }).getByRole('button', { name: 'Otkaži' }).click(); // the title follows the name
  await page.getByRole('button', { name: 'Odbaci' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Šarka test 95°' })).toBeVisible();

  // Delete: it has a role → offered archive; "Ipak obriši", then Poništi brings it back.
  await page.getByRole('button', { name: 'Šarka test 95°' }).click();
  await edit.getByRole('button', { name: 'Obriši' }).click();
  await page.getByRole('button', { name: 'Ipak obriši' }).click();
  await expect(page.getByRole('button', { name: 'Šarka test 95°' })).toBeHidden();
  await page.getByRole('status').getByRole('button', { name: 'Poništi' }).click();
  await expect(page.getByRole('button', { name: 'Šarka test 95°' })).toBeVisible();
  await expect.poll(async () => (await items()).find(i => i.name === 'Šarka test 95°')).toMatchObject({ role: 'hingeSet', isDefault: true, price: 51240 });
});

test('import: template shown, file read, columns mapped, check per row, apply, undo the whole import', async ({ browser }) => {
  const session = await owner();
  const page = await browserWith(browser, session, {}, '/admin/katalog/okov');
  await expect(page.getByText('Ovde još nema artikala.')).toBeVisible();
  await page.getByRole('button', { name: 'Uvezi' }).first().click();
  const dlg = page.getByRole('dialog', { name: 'Uvoz u katalog' });
  await expect(dlg.getByText('Kolone fajla „okov.csv“ — redom, * je obavezno')).toBeVisible();
  await expect(dlg.getByRole('cell', { name: 'ugao=110|tip=na-rub|usporivac=da' }).first()).toBeVisible(); // format table + Excel example
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-1.png` });
  await dlg.getByRole('button', { name: 'Dalje' }).click();
  const csv = readFileSync(new URL('../../../fixtures/import/okov.csv', import.meta.url), 'utf8') + 'NG-200;Nogica 200 mm;Hettich;nogica;leg;;kom;dvesta;Okov Centar;\n';
  await dlg.locator('input[type=file]').first().setInputFiles({ name: 'okov-decembar.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(dlg.getByText('5 redova · UTF-8')).toBeVisible();
  await dlg.getByRole('button', { name: 'Dalje' }).click();
  await expect(dlg.getByText('automatski')).toHaveCount(10);
  await dlg.getByRole('button', { name: 'Dalje' }).click();
  await expect(dlg.getByText('Greška — preskače se').locator('..')).toContainText('1');
  await expect(dlg.getByRole('row', { name: /NG-200/ })).toContainText('cena nije broj');
  await expect(dlg.getByRole('row', { name: /71B3550/ })).toContainText('novi dobavljač: Okov Centar');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-4.png` });
  await dlg.getByRole('button', { name: 'Uvezi 4 ispravnih' }).click();
  await expect(page.getByRole('status')).toContainText('Uvezeno 4 novih, izmenjeno 0, preskočeno 1 (greške).');
  await expect(page.getByRole('button', { name: 'Ručka šipka 128 crna mat' })).toBeVisible();
  await page.getByRole('status').getByRole('button', { name: 'Poništi' }).click();
  await expect(page.getByText('Ovde još nema artikala.')).toBeVisible();
  const auth = { headers: { Authorization: `Bearer ${session.accessToken}` } };
  const org = (await fetch(`${API}/organizations`, auth).then(r => r.json()))[0].id;
  await expect.poll(async () => (await fetch(`${API}/organizations/${org}/suppliers?archived=1`, auth).then(r => r.json())).length).toBe(0);
});

test('Dobavljači: cards, sheet with their prices, edit, add, delete, import their price list', async ({ browser }) => {
  const { session, org, auth } = await seeded();
  const page = await browserWith(browser, session, {}, '/admin/katalog/dobavljaci');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Dobavljači');
  const card = page.getByRole('button', { name: 'Okov Centar' });
  await expect(card).toContainText('Jagodina');
  await expect(card).toContainText('Rok 2 dana · Dostava: besplatna');
  await expect(card).toContainText('7 artikala sa cenom'); // okov 4 + repro 3 of the templates
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-list.png` });
  await card.click();
  const sheet = page.getByRole('dialog', { name: 'Okov Centar' });
  await expect(sheet.getByText(/Njegove cene · \d+ artikala/)).toBeVisible();
  await expect(sheet.getByRole('cell', { name: /Šarka CLIP top BLUMOTION/ })).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-sheet.png` });
  await sheet.getByLabel('Telefon').fill('+381 35 000 111');
  await sheet.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByRole('status')).toContainText('Sačuvano: Okov Centar');
  await expect.poll(async () => (await fetch(`${API}/organizations/${org}/suppliers`, { headers: auth }).then(r => r.json())).find((x: { name: string }) => x.name === 'Okov Centar').phone).toBe('+381 35 000 111');

  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Novi dobavljač' });
  await add.getByLabel('Naziv *').fill('Okov Plus');
  await add.getByLabel('Mesto').fill('Kragujevac');
  await add.getByRole('button', { name: 'Okov', exact: true }).click();
  await add.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByRole('button', { name: 'Okov Plus' })).toContainText('Kragujevac');
  await page.getByRole('button', { name: 'Okov Plus' }).click();
  await page.getByRole('dialog', { name: 'Okov Plus' }).getByRole('button', { name: 'Obriši' }).click();
  await page.getByRole('button', { name: 'Ipak obriši' }).click();
  await expect(page.getByRole('button', { name: 'Okov Plus' })).toBeHidden();

  await page.getByRole('button', { name: 'Okov Centar' }).click();
  await page.getByRole('button', { name: 'Uvezi cenovnik dobavljača' }).click();
  await expect(page.getByRole('dialog', { name: 'Uvoz u katalog' }).getByText('Kolone fajla „cenovnik-dobavljaca.csv“ — redom, * je obavezno')).toBeVisible();
});

test('Pravila cene: margin, VAT, waste and rounding are saved to the price settings that Obračun uses', async ({ browser }) => {
  const session = await owner();
  const page = await browserWith(browser, session, {}, '/admin/katalog/pravila');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Pravila cene');
  await page.getByLabel('Marža (%)').fill('30');
  await page.getByLabel('Otpad ploča (%)').fill('abc');
  await page.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByRole('alert')).toContainText('Upiši procente od 0 do 100.');
  await page.getByLabel('Otpad ploča (%)').fill('12,5');
  await page.getByRole('tab', { name: 'Po m²' }).click();
  await page.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByRole('status')).toContainText('Sačuvana pravila cene');
  const auth = { headers: { Authorization: `Bearer ${session.accessToken}` } };
  const org = (await fetch(`${API}/organizations`, auth).then(r => r.json()))[0].id;
  await expect.poll(async () => (await fetch(`${API}/organizations/${org}/store/prices`, auth).then(r => r.json())).data, { timeout: 10_000 })
    .toMatchObject({ marginPct: 30, vatPct: 20, wastePct: 12.5, rounding: 'm2' });
});

test('Obračun uses the catalogue: the default hinge keeps its price, the other roles come from the old price list', async ({ browser }) => {
  const session = await workshopOwner(); // the move fills the other roles from the old price list (the hinge already has a default)
  const auth = { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id;
  await fetch(`${API}/organizations/${org}/catalog`, { method: 'POST', headers: auth,
    body: JSON.stringify({ category: 'hardware', sub: 'sarka', name: 'Šarka iz kataloga', unit: 'komplet', price: 99900, role: 'hingeSet', isDefault: true }) });
  const page = await browserWith(browser, session, { 'kroj-project': { state: { project: example() }, version: 0 } }, '/ponuda');
  const hinge = page.getByRole('row', { name: /Šarka sa usporivačem \+ pločica/ });
  await expect(hinge).toContainText('999');
  await expect(page.getByRole('row', { name: /Klizači za fioke/ })).toContainText('3.900'); // no default drawer kit → the old price
});

test('step 5: the old price list moves into the catalogue once; then the catalogue alone prices the quote', async ({ browser }) => {
  const session = await workshopOwner();
  const auth = { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id as string;
  const old = { ...JSON.parse(JSON.stringify(EXAMPLE_PRICES)), hingeSet: 51500 };
  await fetch(`${API}/organizations/${org}/store/prices`, { method: 'PUT', headers: auth, body: JSON.stringify({ data: { prices: old, marginPct: 25, vatPct: 20, wastePct: 15, rounding: 'sheet' } }) });
  const page = await browserWith(browser, session, { 'kroj-project': { state: { project: example() }, version: 0 } }, '/admin/katalog/okov');
  const hinge = page.getByRole('button', { name: 'Šarka sa usporivačem + pločica' });
  await expect(hinge).toContainText('515,00');
  await expect(hinge).toContainText('Podrazumevano');
  await expect(page.getByText(/Nema podrazumevanog artikla/)).toBeHidden();
  const list = async () => (await fetch(`${API}/organizations/${org}/catalog`, { headers: auth }).then(r => r.json())) as { role?: string; price: number; id: string }[];
  const n = (await list()).length;
  expect(n).toBeGreaterThan(20);
  await page.reload();
  await expect(hinge).toBeVisible();
  expect((await list()).length).toBe(n); // once
  // From now on the catalogue alone counts: the hinge's catalogue price, and a role whose item is archived is 0.
  const drawer = (await list()).find(i => i.role === 'drawerKit')!;
  await fetch(`${API}/catalog/${drawer.id}`, { method: 'PUT', headers: auth, body: JSON.stringify({ archived: true }) });
  await page.goto('/ponuda');
  await expect(page.getByRole('row', { name: /Šarka sa usporivačem \+ pločica/ })).toContainText('515');
  // a needed line without a price stays at 0 and the quote warns (user 2026-12-02: never silently free)
  await expect(page.getByRole('row', { name: /Klizači za fioke/ })).toContainText('0');
  await expect(page.getByRole('alert').filter({ hasText: 'Nema cene u cenovniku' })).toContainText('Klizači za fioke');
});

test('step 5b: old 3D looks of boards move onto their catalogue items once; Biblioteka points there', async ({ browser }) => {
  const session = await workshopOwner();
  const auth = { Authorization: `Bearer ${session.accessToken}` };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id as string;
  const looks = { 'iv18-u708': { repeat: { w: 1400, h: 2800 }, grain: 'none', finish: 'gloss', license: 'own' }, 'wt:Hrast': { grain: 'length', finish: 'satin', license: 'cc0' } };
  const page = await browserWith(browser, session, { 'kroj-looks': { state: { looks }, version: 0 }, 'kroj-project': { state: { project: example() }, version: 0 } }, '/admin/katalog/ploce');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ploče');
  const item = async () => ((await fetch(`${API}/organizations/${org}/catalog?category=board`, { headers: auth }).then(r => r.json())) as { code?: string; look?: Record<string, unknown> }[]).find(i => i.code === 'iv18-u708');
  await expect.poll(async () => (await item())?.look).toEqual({ repeat: { w: 1400, h: 2800 }, finish: 'Sjaj', license: 'own' });
  await page.goto('/admin/biblioteka');
  await expect(page.getByRole('note')).toContainText('Ploče iz kataloga');
  await expect(page.getByRole('link', { name: 'Katalog i cene → Ploče' })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Iverica 18 siva U708/ })).toHaveCount(0); // its look is in the catalogue now
  await expect(page.getByRole('cell', { name: /Radna ploča hrast/ })).toBeVisible();
});

test('step 5b: Poređenje compares the suppliers of the catalogue with their prices', async ({ browser }) => {
  const { session } = await seeded();
  const page = await browserWith(browser, session, { 'kroj-project': { state: { project: example() }, version: 0 } }, '/poredjenje');
  const firms = page.getByRole('group', { name: /Firme u poređenju/ });
  await expect(firms.getByText('Pilana Jovanović')).toBeVisible();
  await expect(firms.getByText('Drvo Promet')).toBeVisible();
  await expect(firms.getByText('Ploča Plus')).toHaveCount(0); // the old example firms are gone
  await expect(page.getByRole('link', { name: 'Dobavljači i njihove cene' })).toHaveAttribute('href', '/admin/katalog/dobavljaci');
  // Pilana Jovanović has W980 (6.890,00 from its price list) but not U708 → named in the warning.
  await expect(page.getByRole('alert').filter({ hasText: 'Pilana Jovanović: nema cene za' })).toContainText('U708');
});

test('signed out: the catalogue says it lives on the workshop account', async ({ page }) => {
  await page.goto('/admin/katalog/ploce');
  await expect(page.getByText('Katalog i cene se čuvaju na nalogu radionice.')).toBeVisible();
});

test('3D offers only the catalogue boards (one per decor + thickness); the choice is priced in Ponuda, the worktop per metre, Poređenje per supplier', async ({ browser }) => {
  const session = await owner();
  const auth = { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id as string;
  const imp = async (s: ImportSection, csv: string) => {
    const t = parseCsv(csv);
    const r = await fetch(`${API}/organizations/${org}/import`, { method: 'POST', headers: auth, body: JSON.stringify({ section: s, apply: true, rows: rowsToRecords(s, t, autoMap(s, t[0])) }) });
    expect(r.status).toBe(200);
  };
  await imp('dobavljaci', 'naziv;mesto\nKastor;Jagodina\nPinoles;Beograd\n');
  await imp('ploce', 'sifra;naziv;proizvodjac;vrsta;debljina_mm;duzina_mm;sirina_mm;dekor_sifra;jedinica;cena_rsd;dobavljac\n'
    + 'K-W1100;Iverica 18 bela W1100 (Kastor);Egger;iverica;18;2800;2070;W1100;ploca;6000,00;Kastor\n'
    + 'P-W1100;Iverica 18 bela W1100 (Pinoles);Egger;iverica;18;2800;2070;W1100;m2;1000,00;Pinoles\n' // 1.000 / m² × 5,796 m² = 5.796 per sheet: cheaper
    + 'P-H1145;Iverica 18 hrast Bardolino H1145;Egger;iverica;18;2800;2070;H1145;ploca;9000,00;Pinoles\n'
    + 'P-K203;Radna ploča 38 granit antracit K203;Kronospan;radna-ploca;38;4100;600;K203;m;5159,00;Pinoles\n');
  const page = await browserWith(browser, session, { 'kroj-project': { state: { project: example() }, version: 0 } }, '/3d');
  const look = page.getByRole('complementary', { name: 'Izgled za kupca' });
  await expect(look.getByRole('button', { name: 'Iverica 18 bela W1100 (Pinoles)', exact: true })).toBeVisible(); // the cheaper of the two suppliers
  await expect(look.getByRole('button', { name: 'Iverica 18 bela W1100 (Kastor)', exact: true })).toHaveCount(0);
  await look.getByRole('button', { name: 'Iverica 18 bela W1100 (Pinoles)', exact: true }).hover(); // the tooltip names who sells it, the chosen one first
  await expect(page.getByRole('tooltip')).toContainText('Dobavljači: Pinoles, Kastor');
  await expect(look.getByRole('button', { name: 'Hrast prirodni' })).toHaveCount(0); // the app's own palette is gone
  await look.getByRole('button', { name: 'Iverica 18 hrast Bardolino H1145', exact: true }).click();
  await expect(look.getByRole('button', { name: 'Iverica 18 hrast Bardolino H1145', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await look.getByRole('button', { name: 'Radna ploča 38 granit antracit K203' }).click();
  await look.getByRole('button', { name: 'Dekori fronti — sve ploče iz kataloga — Fronte' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Iverica 18 hrast Bardolino H1145/ })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  // Korpus for the whole project: every unit's carcass moves to W1100
  await look.getByRole('button', { name: 'Korpus: Iverica 18 bela W1100 (Pinoles)' }).click();
  await expect(look.getByRole('button', { name: 'Korpus: Iverica 18 bela W1100 (Pinoles)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(look.getByText('Iverica 18 bela W1100 (Pinoles) · svi elementi')).toBeVisible();

  await go(page, '/ponuda');
  await expect(page.getByRole('row', { name: /Iverica 18 bela W1100 \(Pinoles\)/ }).first()).toContainText('5.796'); // 1.000 / m² × 5,796 m²
  await expect(page.getByRole('row', { name: /Iverica 18 hrast Bardolino H1145 — fronte \(ploča\)/ })).toContainText('9.000');
  await expect(page.getByRole('row', { name: /Radna ploča 38 .*\(m\)/ })).toContainText('5.159');

  await go(page, '/poredjenje');
  await expect(page.getByRole('alert').filter({ hasText: 'Kastor: nema cene za' })).toContainText('H1145'); // Kastor has W1100 only
});

test('3D: a workshop without boards in the catalogue is sent to Katalog i cene', async ({ browser }) => {
  const session = await owner();
  const page = await browserWith(browser, session, { 'kroj-project': { state: { project: example() }, version: 0 } }, '/3d');
  const look = page.getByRole('complementary', { name: 'Izgled za kupca' });
  await expect(look.getByRole('button', { name: 'Bela mat' })).toHaveCount(0);
  // Fronte, Korpus, Radna ploča: one line each, linking to the catalogue
  await expect(look.getByRole('link', { name: 'Katalog i cene → Ploče' })).toHaveCount(3);
  await expect(look.getByRole('link', { name: 'Katalog i cene → Ploče' }).first()).toHaveAttribute('href', '/admin/katalog/ploce');
});

test('Element: Korpus lists the catalogue boards; a picked one joins the project and is priced in Ponuda', async ({ browser }) => {
  const session = await owner();
  const auth = { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id as string;
  const t = parseCsv('sifra;naziv;proizvodjac;vrsta;debljina_mm;duzina_mm;sirina_mm;dekor_sifra;jedinica;cena_rsd;dobavljac\n'
    + 'K-W10300;Iverica 18 bela W10300 (Kastor);Pfleiderer;iverica;18;2800;2100;W10300;ploca;8326,08;\n'
    + 'P-HDF3;HDF 3 bela poleđina;Kronospan;poledjina;3;2800;2070;;ploca;3297,92;\n');
  await fetch(`${API}/organizations/${org}/import`, { method: 'POST', headers: auth, body: JSON.stringify({ section: 'ploce', apply: true, rows: rowsToRecords('ploce', t, autoMap('ploce', t[0])) }) });
  const page = await browserWith(browser, session, { 'kroj-project': { state: { project: example() }, version: 0 } }, '/element/D1');
  const card = page.getByRole('region', { name: 'Mere i vrsta elementa' });
  await card.getByRole('combobox', { name: 'Poleđina' }).click();
  await expect(page.getByRole('option', { name: 'HDF 3 bela poleđina' })).toBeVisible();
  await page.keyboard.press('Escape');
  await card.getByRole('combobox', { name: 'Korpus' }).click();
  await expect(page.getByRole('option', { name: 'HDF 3 bela poleđina' })).toHaveCount(0); // backs are not carcass boards
  await page.getByRole('option', { name: 'Iverica 18 bela W10300 (Kastor)' }).click();
  await expect(card.getByRole('combobox', { name: 'Korpus' })).toContainText('Iverica 18 bela W10300 (Kastor)');
  await go(page, '/ponuda');
  await expect(page.getByRole('row', { name: /Iverica 18 bela W10300 \(Kastor\) \(ploča\)/ })).toContainText('8.326');
});

test('Korpus · Po grupama (design Pogled3DIznad): the Iznad group gets its own carcass board, priced in Ponuda; Jedan dekor brings it back', async ({ browser }) => {
  const session = await owner();
  const auth = { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id as string;
  const t = parseCsv('sifra;naziv;proizvodjac;vrsta;debljina_mm;duzina_mm;sirina_mm;dekor_sifra;jedinica;cena_rsd\n'
    + 'W1100;Iverica 18 bela W1100;Egger;iverica;18;2800;2070;W1100;ploca;6000,00\n'
    + 'U961;Iverica 18 grafit U961;Egger;iverica;18;2800;2070;U961;ploca;7000,00\n');
  expect((await fetch(`${API}/organizations/${org}/import`, { method: 'POST', headers: auth, body: JSON.stringify({ section: 'ploce', apply: true, rows: rowsToRecords('ploce', t, autoMap('ploce', t[0])) }) })).status).toBe(200);
  const page = await browserWith(browser, session, { 'kroj-project': { state: { project: example() }, version: 0 } }, '/projekat');
  await stackOnG1(page);
  await go(page, '/3d');
  const look = page.getByRole('complementary', { name: 'Izgled za kupca' });
  await look.getByRole('button', { name: 'Korpus: Iverica 18 bela W1100' }).click(); // Jedan dekor: every unit
  await expect(look.getByText('Iverica 18 bela W1100 · svi elementi')).toBeVisible();
  await look.getByRole('tab', { name: 'Po grupama' }).click();
  await expect(look.getByText('1 dekor korpusa')).toBeVisible();
  await look.getByRole('button', { name: /^Iznad.*G5/ }).click();
  await look.getByRole('button', { name: 'Korpus Iznad: Iverica 18 grafit U961' }).click();
  await expect(look.getByText('2 dekora korpusa')).toBeVisible();
  await expect(look.getByRole('button', { name: /^Gornji.*W1100/ })).toBeVisible(); // the other groups keep theirs
  await page.getByRole('radio', { name: 'Realni prikaz' }).click();
  await expect(page.locator('main canvas')).toBeVisible();

  await go(page, '/krojna-lista');
  await expect(page.getByRole('heading', { name: 'Iverica 18 grafit U961 · korpus' })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Stranica G5 2 / })).toBeVisible(); // G5's carcass, on its own board
  await go(page, '/ponuda');
  await page.waitForURL(/\/ponuda/);
  await expect(page.getByRole('row', { name: /Iverica 18 grafit U961/ }).first()).toContainText('7.000');
  await go(page, '/3d');
  await look.getByRole('tab', { name: 'Jedan dekor' }).nth(1).click(); // Korpus's tabs (Fronte has the first)
  await expect(look.getByText('Iverica 18 bela W1100 · svi elementi')).toBeVisible();
  await go(page, '/ponuda');
  await expect(page.getByRole('row', { name: /Iverica 18 grafit U961/ })).toHaveCount(0);
});
