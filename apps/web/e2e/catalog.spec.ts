// Katalog i cene (docs/ADMIN_KATALOG.md): the templates of fixtures/import imported through the API show up in the list;
// filters, table, inline price and bulk archive work against the server. Needs the local API (skipped otherwise).
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { autoMap, parseCsv, rowsToRecords, type ImportSection } from 'engine';
import { API, apiUp, browserWith, workshopOwner } from './api';

test.beforeAll(async () => { test.skip(!(await apiUp()), 'local API not running'); });

async function seeded() {
  const session = await workshopOwner();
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
  if (process.env.SHOT) { await page.getByRole('button', { name: 'Aktivni' }).click(); await page.getByRole('tab', { name: 'Paleta' }).click(); await page.screenshot({ path: process.env.SHOT }); }
});

test('signed out: the catalogue says it lives on the workshop account', async ({ page }) => {
  await page.goto('/admin/katalog/ploce');
  await expect(page.getByText('Katalog i cene se čuvaju na nalogu radionice.')).toBeVisible();
});
