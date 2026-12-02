// Uvezi prostor (DXF, skener): the sketch and the wall table before loading, layer roles change it, loading replaces the
// room (asks when units would go) and Poništi brings the old one back. Files: fixtures/rooms.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open } from './util';

const room = (id: string) => fileURLToPath(new URL(`../../../fixtures/rooms/${id}.dxf`, import.meta.url));
const openImport = async (page: import('@playwright/test').Page, id: string) => {
  await open(page, '/projekat');
  await page.getByRole('button', { name: 'Projekat' }).click();
  await page.getByRole('menuitem', { name: 'Uvezi prostor (DXF, skener)' }).click();
  await page.getByLabel('DXF datoteka').setInputFiles(room(id));
  return page.getByRole('dialog', { name: 'Uvezi prostor iz crteža' });
};

test('08: walls, angles and flatness in the table; footer counts; Ispravi drops the flatness', async ({ page }) => {
  const d = await openImport(page, '08-kombinovano');
  await expect(d.getByRole('img', { name: 'Skica prostora iz datoteke' })).toBeVisible();
  const rows = d.getByRole('row');
  await expect(rows.nth(1)).toContainText('A3800');
  await expect(rows.nth(2)).toContainText('91,2°');
  await expect(rows.nth(1)).toContainText('10,9 mm');
  await expect(d).toContainText('4 zida · 2 otvora');
  await expect(d.getByText(/upozorenja za montažu/)).toBeVisible();
  await d.getByRole('tab', { name: 'Ispravi zidove' }).click();
  await expect(rows.nth(1)).not.toContainText('10,9 mm');
});

test('layer roles: ZIDOVI as "Ne uvozi" leaves no walls and Učitaj is off', async ({ page }) => {
  const d = await openImport(page, '01-pravougaona');
  await d.getByRole('tablist', { name: 'Uloga sloja ZIDOVI' }).getByRole('tab', { name: 'Ne uvozi' }).click();
  await expect(d.getByText('Nijedan sloj nije označen kao')).toBeVisible();
  await expect(d.getByRole('button', { name: 'Učitaj u prostor' })).toBeDisabled();
});

test('07: the column is an obstacle; loading asks (units go), replaces the room, Poništi brings it back', async ({ page }) => {
  const d = await openImport(page, '07-stub-nisa');
  await expect(d).toContainText('8 zidova · 0 otvora · 1 prepreka');
  await expect(d.getByRole('row').nth(1)).toContainText('4200 · stub na 1500');
  await d.getByRole('button', { name: 'Učitaj u prostor' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Zameniti prostor uvezenim?');
  await page.getByRole('button', { name: 'Da, učitaj u prostor' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Prostor je uvezen iz crteža.' })).toBeVisible();
  await expect(page.getByRole('img', { name: /\bD5 \S+ 600\b/ })).toHaveCount(0);
  await page.getByRole('status').getByRole('button', { name: 'Poništi' }).click();
  await expect(page.getByRole('img', { name: /\bD5 \S+ 600\b/ })).toBeVisible();
});

test('after loading: numbered places on the plan, the panel picks a solution, Provera → Montaža lists what it needs', async ({ page }) => {
  const d = await openImport(page, '08-kombinovano');
  await d.getByLabel('Izmerena dužina zida A u mm').fill('3200'); // the example's wall A: its units stay
  await d.getByRole('button', { name: 'Učitaj u prostor' }).click();
  await page.getByRole('button', { name: 'Da, učitaj u prostor' }).click();
  await expect(page.getByRole('img', { name: /\bD2 \S+ 800\b/ })).toBeVisible();
  const first = page.getByRole('button', { name: /^Mesto 1: Zid A/ });
  await first.click();
  const panel = page.getByRole('complementary', { name: 'Izabrano mesto za montažu' });
  await expect(panel).toContainText('Ravnost zida A');
  const choice = panel.getByRole('combobox').first();
  await choice.click();
  await page.getByRole('option', { name: 'Silikon' }).click();
  await expect(choice).toHaveText('Silikon');
  await page.getByRole('button', { name: /upozorenj/ }).click();
  const check = page.getByRole('region', { name: 'Montaža' });
  await expect(check).toContainText(': Silikon');
  await expect(check).toContainText('Silikon uz zid');
  const [pdf] = await Promise.all([page.waitForEvent('download'), check.getByRole('button', { name: 'Montažni list (PDF)' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^montazni-list-.*\.pdf$/);
  const bytes = readFileSync((await pdf.path())!);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  if (process.env.PDF_OUT) await pdf.saveAs(process.env.PDF_OUT);
  await page.keyboard.press('Escape'); // Provera opens over the left tool bar
  await page.getByRole('button', { name: 'Prikaži odstupanja zidova uvećano 20 puta' }).click();
  await expect(page.getByRole('button', { name: 'Prikaži odstupanja zidova uvećano 20 puta' })).toHaveAttribute('aria-pressed', 'true');
});

test('Brzi start → Imam crtež / sken: a new project with the drawing\'s room and no units, opened in Prostor', async ({ page }) => {
  await open(page, '/brzi-start');
  await page.getByRole('button', { name: 'Imam crtež / sken (DXF)' }).click();
  await page.getByLabel('DXF datoteka').setInputFiles(room('07-stub-nisa'));
  await page.getByRole('dialog', { name: 'Uvezi prostor iz crteža' }).getByRole('button', { name: 'Učitaj u prostor' }).click();
  await expect(page).toHaveURL(/\/projekat/);
  const plan = page.getByRole('img', { name: /^Tlocrt: 8 zidova,?$/ });
  await expect(plan).toBeVisible();
  await expect(plan).not.toContainText('NaN');
});

test('Nacrti → Napravi zidove iz crteža opens the import dialog in Prostor', async ({ page }) => {
  await open(page, '/nacrti');
  await page.getByRole('button', { name: 'Napravi zidove iz crteža (DXF, skener)' }).click();
  await expect(page).toHaveURL(/\/projekat/);
  await expect(page.getByRole('dialog', { name: 'Uvezi prostor iz crteža' })).toBeVisible();
});
