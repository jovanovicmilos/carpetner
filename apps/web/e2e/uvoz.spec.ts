// Uvezi prostor (DXF, skener): the sketch and the wall table before loading, layer roles change it, loading replaces the
// room (asks when units would go) and Poništi brings the old one back. Files: fixtures/rooms.
import { expect, test } from '@playwright/test';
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
  await expect(page.getByText('D5 · 600')).toHaveCount(0);
  await page.getByRole('status').getByRole('button', { name: 'Poništi' }).click();
  await expect(page.getByText('D5 · 600')).toBeVisible();
});
