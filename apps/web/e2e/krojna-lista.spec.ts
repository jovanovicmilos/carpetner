// Krojna lista edited by hand before the export (user 2026-12-02): an open line at the bottom of each table adds a part,
// the bin deletes a line; deleted computed lines come back with "Vrati obrisane redove".
import { expect, test } from '@playwright/test';
import { open } from './util';

const pieces = async (page: import('@playwright/test').Page) => Number(/(\d+) del/.exec(await page.getByText(/elemenata · \d+ del/).textContent() ?? '')![1]);

test('add a part on the open line; deleting asks first and can be undone; computed lines come back with Vrati obrisane redove', async ({ page }) => {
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

  // asks first: Otkaži keeps the line
  await row.getByRole('button', { name: /Obriši red/ }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Obrisati red iz krojne liste?');
  await expect(dialog).toContainText('Rezervna polica (dodato ručno)');
  await dialog.getByRole('button', { name: 'Otkaži' }).click();
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: /Obriši red/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Obriši red' }).click();
  await expect(row).toHaveCount(0);
  await expect.poll(() => pieces(page)).toBe(start);
  // Poništi brings it back
  await page.getByRole('status').filter({ hasText: 'Obrisan red' }).getByRole('button', { name: 'Poništi' }).click();
  await expect(row).toHaveCount(1);
  await expect.poll(() => pieces(page)).toBe(start + 2);
  await row.getByRole('button', { name: /Obriši red/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Obriši red' }).click();
  await expect(row).toHaveCount(0);

  const first = list.getByRole('row').nth(1);
  const n = Number(await first.getByRole('cell').nth(2).textContent());
  await first.getByRole('button', { name: /Obriši red/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Obriši red' }).click();
  await expect.poll(() => pieces(page)).toBe(start - n);
  await page.getByRole('status').filter({ hasText: 'Obrisan red' }).getByRole('button', { name: 'Poništi' }).click();
  await expect.poll(() => pieces(page)).toBe(start);
  await first.getByRole('button', { name: /Obriši red/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Obriši red' }).click();
  await expect.poll(() => pieces(page)).toBe(start - n);
  await page.getByRole('button', { name: /Vrati obrisane redove/ }).click();
  await expect.poll(() => pieces(page)).toBe(start);
  await expect(page.getByRole('button', { name: /Vrati obrisane redove/ })).toHaveCount(0);
});

// Order for the saw shop (user 2026-12-04): no customer data in what goes out (file names, PDF), and the supplier list is real.
test('Pošalji narudžbinu: suppliers listed, files carry an order reference, not the customer', async ({ page }) => {
  await open(page, '/krojna-lista');
  const sendBox = page.getByRole('region', { name: 'Slanje' });
  await sendBox.getByRole('combobox', { name: 'Pilana / stovarište' }).click();
  await expect(page.getByRole('option', { name: '[PILANA A]' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Dodaj novog dobavljača…' })).toBeVisible();
  await page.getByRole('option', { name: '[PILANA B]' }).click();
  const names: string[] = [];
  page.on('download', d => names.push(d.suggestedFilename()));
  const pdf = page.waitForEvent('download', d => d.suggestedFilename().endsWith('.pdf'));
  await sendBox.getByRole('button', { name: 'Preuzmi PDF / Excel' }).click();
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load((await import('node:fs')).readFileSync((await (await pdf).path())!));
  await expect.poll(() => names.length).toBeGreaterThanOrEqual(3);
  for (const n of names) { expect(n).toMatch(/^krojna-lista-nalog-[a-z0-9]+\.(csv|xlsx|pdf)$/); expect(n).not.toMatch(/petrovi/i); }
  expect(doc.getTitle()).toMatch(/^Krojna lista — Nalog [A-Z0-9]+$/); // the header line uses the same name
});
