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

// Order for the saw shop (user 2026-12-04): no customer data in what goes out (file names, PDF), the chosen saw shop's name on the
// PDF, a real supplier list, and every "Šta šaljem" checkbox changes what is produced (Nalepnice = a labels PDF).
test('Pošalji narudžbinu: suppliers, saw shop name not customer, checkboxes decide the files, labels PDF', async ({ page }) => {
  const { PDFDocument } = await import('pdf-lib');
  const fs = await import('node:fs');
  await open(page, '/krojna-lista');
  const sendBox = page.getByRole('region', { name: 'Slanje' });
  await sendBox.getByRole('combobox', { name: 'Pilana / stovarište' }).click();
  await expect(page.getByRole('option', { name: '[PILANA A]' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Dodaj novog dobavljača…' })).toBeVisible();
  await page.getByRole('option', { name: '[PILANA B]' }).click();
  const box = (name: RegExp) => sendBox.getByRole('checkbox', { name });
  /** Clicks Preuzmi and returns the downloads by file name. */
  const grab = async (count: number) => {
    const got: import('@playwright/test').Download[] = [];
    const onDl = (d: import('@playwright/test').Download) => got.push(d);
    page.on('download', onDl);
    await sendBox.getByRole('button', { name: 'Preuzmi PDF / Excel' }).click();
    await expect.poll(() => got.length).toBe(count);
    await page.waitForTimeout(300); // nothing more comes
    page.off('download', onDl);
    expect(got.length).toBe(count);
    return Object.fromEntries(await Promise.all(got.map(async d => [d.suggestedFilename(), fs.readFileSync((await d.path())!)] as const)));
  };

  // default: parts + worktops + hardware → CSV, Excel, PDF
  let files = await grab(3);
  for (const n of Object.keys(files)) { expect(n).toMatch(/^krojna-lista-nalog-[a-z0-9]+\.(csv|xlsx|pdf)$/); expect(n).not.toMatch(/petr|trovi|rovic|kuhin/i); } // no piece of the id / customer ("TROVIC" leaked once)
  const pdfName = Object.keys(files).find(n => n.endsWith('.pdf'))!;
  expect((await PDFDocument.load(files[pdfName])).getTitle()).toMatch(/^Krojna lista — \[PILANA B\] · Nalog [A-Z0-9]+$/); // the header uses the same

  // labels on, parts off: no CSV any more, a labels PDF with one label per piece (24 a page)
  await box(/Nalepnice/).click();
  await box(/Krojna lista \+ kantovanje/).click();
  files = await grab(3); // Excel (worktops, hardware), PDF, labels
  expect(Object.keys(files).some(n => n.endsWith('.csv'))).toBe(false);
  const labels = Object.entries(files).find(([n]) => n.startsWith('nalepnice-'))!;
  expect(labels[0]).toMatch(/^nalepnice-nalog-[a-z0-9]+\.pdf$/);
  const pieces = Number(/(\d+) del/.exec(await page.getByText(/elemenata · \d+ del/).textContent() ?? '')![1]);
  expect((await PDFDocument.load(labels[1])).getPageCount()).toBe(Math.ceil(pieces / 24));

  // only labels: just the labels PDF
  await box(/Radne ploče/).click(); await box(/Okov/).click();
  files = await grab(1);
  expect(Object.keys(files)[0]).toMatch(/^nalepnice-/);
  // nothing ticked: a message, no files
  await box(/Nalepnice/).click();
  await sendBox.getByRole('button', { name: 'Preuzmi PDF / Excel' }).click();
  await expect(sendBox.getByText('Označi bar jednu stavku u „Šta šaljem“.')).toBeVisible();
});
