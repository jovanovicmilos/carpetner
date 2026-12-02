// Krojna lista edited by hand before the export (user 2026-12-02): an open line at the bottom of each table adds a part,
// the bin deletes a line; deleted computed lines come back with "Vrati obrisane redove".
import { expect, test } from '@playwright/test';
import { open } from './util';

const pieces = async (page: import('@playwright/test').Page) => Number(/(\d+) del/.exec(await page.getByText(/elemenata · \d+ del/).textContent() ?? '')![1]);

test('add a part on the open line, delete it and a computed line, bring the computed one back', async ({ page }) => {
  await open(page, '/krojna-lista');
  const list = page.getByRole('region', { name: 'Spisak delova' });
  await expect(list).toBeVisible();
  const start = await pieces(page);

  const name = list.getByRole('textbox', { name: 'Novi deo: naziv' }).first();
  await name.fill('Rezervna polica');
  await list.getByRole('textbox', { name: /Novi deo: komada/ }).first().fill('2');
  await list.getByRole('textbox', { name: /Novi deo: dužina/ }).first().fill('564');
  await list.getByRole('textbox', { name: /Novi deo: širina/ }).first().press('Enter'); // not filled: nothing added
  await expect.poll(() => pieces(page)).toBe(start);
  await list.getByRole('textbox', { name: /Novi deo: širina/ }).first().fill('300');
  await list.getByRole('button', { name: 'Dodaj deo' }).first().click();
  const row = list.getByRole('row', { name: /Rezervna polica \(dodato ručno\)/ });
  await expect(row).toContainText('564');
  await expect.poll(() => pieces(page)).toBe(start + 2);
  await expect(name).toHaveValue(''); // the open line is empty again

  await row.getByRole('button', { name: /Obriši red/ }).click();
  await expect(row).toHaveCount(0);
  await expect.poll(() => pieces(page)).toBe(start);

  const first = list.getByRole('row').nth(1);
  const n = Number(await first.getByRole('cell').nth(2).textContent());
  await first.getByRole('button', { name: /Obriši red/ }).click();
  await expect.poll(() => pieces(page)).toBe(start - n);
  await page.getByRole('button', { name: /Vrati obrisane redove/ }).click();
  await expect.poll(() => pieces(page)).toBe(start);
  await expect(page.getByRole('button', { name: /Vrati obrisane redove/ })).toHaveCount(0);
});
