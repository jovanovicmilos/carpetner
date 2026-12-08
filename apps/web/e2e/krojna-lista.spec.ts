// Krojna lista edited by hand before the export (user 2026-12-02): an open line at the bottom of each table adds a part,
// the bin deletes a line; deleted computed lines come back with "Vrati obrisane redove".
import { expect, test } from '@playwright/test';
import { go, open } from './util';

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
// PDF, a real supplier list; Podešavanje izvoza (design KrojnaListaIzvoz) decides sections, boards and columns of the files.
test('Pošalji narudžbinu: suppliers, saw shop name not customer, Podešavanje izvoza decides the files', async ({ page }) => {
  const { PDFDocument } = await import('pdf-lib');
  const XLSX = await import('xlsx');
  const fs = await import('node:fs');
  const { unzipSync } = await import('fflate');
  await open(page, '/krojna-lista');
  const sendBox = page.getByRole('region', { name: 'Slanje' });
  await expect(sendBox).toContainText(/U fajlovima i porukama pilani: Nalog [A-Z0-9]{6} — bez imena kupca\./);
  await sendBox.getByRole('combobox', { name: 'Pilana / stovarište' }).click();
  await expect(page.getByRole('option', { name: '[PILANA A]' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Dodaj novog dobavljača…' })).toBeVisible();
  await page.getByRole('option', { name: '[PILANA B]' }).click();
  const summary = sendBox.getByLabel('Šta šaljem');
  await expect(summary).toContainText('Delovi (sve ploče) · Kant za naručivanje · Radne ploče · Okov i repro materijal');
  await expect(summary).toContainText('bez: nalepnice · sve kolone');
  /** Clicks Preuzmi: several files come as one ZIP nalog-xxxxxx.zip with the folder nalog-xxxxxx/ (user 2026-12-04); returns the files by name. */
  const grab = async (count: number) => {
    const dl = page.waitForEvent('download');
    await sendBox.getByRole('button', { name: 'Preuzmi PDF / Excel' }).click();
    const d = await dl, buf = fs.readFileSync((await d.path())!);
    if (count === 1) return { [d.suggestedFilename()]: buf };
    expect(d.suggestedFilename()).toMatch(/^nalog-[a-z0-9]{6}\.zip$/);
    const dir = d.suggestedFilename().replace('.zip', '');
    const entries = Object.entries(unzipSync(new Uint8Array(buf)));
    expect(entries.length).toBe(count);
    for (const [n] of entries) expect(n.startsWith(`${dir}/`)).toBe(true);
    return Object.fromEntries(entries.map(([n, b]) => [n.slice(dir.length + 1), Buffer.from(b)] as const));
  };

  // default: krojna lista PDF + Excel + CSV, worktops PDF, hardware PDF
  let files = await grab(5);
  for (const n of Object.keys(files)) { expect(n).toMatch(/^(krojna-lista|radne-ploce|okov)-nalog-[a-z0-9]+\.(csv|xlsx|pdf)$/); expect(n).not.toMatch(/petr|trovi|rovic|kuhin/i); } // no piece of the id / customer ("TROVIC" leaked once)
  const name = (re: RegExp) => Object.keys(files).find(n => re.test(n))!;
  expect((await PDFDocument.load(files[name(/^krojna-lista.*\.pdf$/)])).getTitle()).toMatch(/^Krojna lista — \[PILANA B\] · Nalog [A-Z0-9]+$/);
  expect((await PDFDocument.load(files[name(/^radne-ploce/)])).getTitle()).toMatch(/^Radne ploče — \[PILANA B\]/);
  const allCsv = files[name(/\.csv$/)].toString('utf8');
  expect(allCsv).toContain('Iverica 16 bela W980');

  // the dialog: Otkaži changes nothing; nothing ticked → Sačuvaj off with the message
  const dlg = page.getByRole('dialog', { name: 'Podešavanje izvoza' });
  await sendBox.getByRole('button', { name: 'Podesi izvoz…' }).click();
  for (const t of ['Delovi po pločama', 'Kant za naručivanje', 'Radne ploče', 'Okov i repro materijal']) await dlg.getByRole('checkbox', { name: t, exact: true }).click();
  await expect(dlg.getByRole('status')).toHaveText('Izaberi bar jednu sekciju.');
  await expect(dlg.getByRole('button', { name: 'Sačuvaj' })).toBeDisabled();
  await dlg.getByRole('button', { name: 'Otkaži' }).click();
  await expect(summary).toContainText('Delovi (sve ploče)');

  // two boards only, no Boja kanta, labels on, worktops and hardware off (the design's example)
  await sendBox.getByRole('button', { name: 'Podesi izvoz…' }).click();
  await expect(dlg.getByRole('checkbox', { name: 'Deo' })).toBeDisabled();
  await dlg.getByRole('checkbox', { name: /^Iverica 16 bela W980/ }).click();
  await dlg.getByRole('checkbox', { name: /^Lesonit 3 beli/ }).click();
  await expect(dlg).toContainText('Ploče 2 od 4');
  await dlg.getByRole('button', { name: 'Nijedna' }).click();
  await expect(dlg.getByRole('status')).toHaveText('Izaberi bar jednu ploču ili isključi delove, kant i nalepnice.');
  await dlg.getByRole('checkbox', { name: /^Iverica 18 bela W980/ }).click();
  await dlg.getByRole('checkbox', { name: /^Iverica 18 siva U708/ }).click();
  await dlg.getByRole('checkbox', { name: 'Boja kanta' }).click();
  for (const t of ['Radne ploče', 'Okov i repro materijal', 'Nalepnice']) await dlg.getByRole('checkbox', { name: t, exact: true }).click();
  const made = dlg.getByLabel('Napravićemo');
  await expect(made).toContainText(/nalepnice-nalog-[a-z0-9]+\.pdf/);
  await expect(made).not.toContainText('radne-ploce');
  const labelCount = Number(/(\d+) nalepnica/.exec(await made.textContent() ?? '')![1]);
  await dlg.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(summary).toContainText('Delovi (2 od 4 ploče) · Kant za naručivanje · Nalepnice');
  await expect(summary).toContainText('bez: radne ploče, okov i repro materijal · bez kolone Boja kanta');

  files = await grab(4); // PDF, Excel, CSV, labels
  const csv = files[name(/\.csv$/)].toString('utf8');
  expect(csv).toContain('Iverica 18 siva U708');
  expect(csv).not.toContain('Iverica 16 bela W980'); expect(csv).not.toContain('Lesonit');
  expect(csv.split('\n')[0]).toBe(allCsv.split('\n')[0]); // the saw program keeps every column
  const sheet = XLSX.read(files[name(/\.xlsx$/)]).Sheets['Krojna lista'];
  const head = (XLSX.utils.sheet_to_json(sheet, { header: 1 })[0] as string[]);
  expect(head).toContain('Kant'); expect(head).not.toContain('Boja kanta');
  const labels = await PDFDocument.load(files[name(/^nalepnice-/)]);
  expect(labels.getPageCount()).toBe(Math.ceil(labelCount / 24));

  // Delovi u tabeli → Po elementu (user 2026-12-08): one line per element, in element order; the Elementi column is forced on
  await sendBox.getByRole('button', { name: 'Podesi izvoz…' }).click();
  await dlg.getByRole('checkbox', { name: 'Elementi' }).click();
  await dlg.getByRole('radio', { name: 'Po elementu' }).click();
  await expect(dlg.getByRole('checkbox', { name: 'Elementi' })).toBeChecked();
  await expect(dlg.getByRole('checkbox', { name: 'Elementi' })).toBeDisabled();
  await dlg.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(summary).toContainText('Nalepnice · po elementu');
  files = await grab(4);
  const perEl = files[name(/\.csv$/)].toString('utf8').trim().split('\r\n').slice(1).map(l => l.split(';')[2]);
  expect(perEl.every(e => !e.includes(','))).toBe(true); // never two elements on one line
  expect(perEl.filter((e, i) => e !== perEl[i - 1])).toEqual([...new Set(perEl)]); // one block per element
  expect(perEl.length).toBeGreaterThan(csv.trim().split('\r\n').length - 1);
  // Excel as the screen grouped by element: a title row per element, its lines with Poz. and Materijal
  const xl = XLSX.utils.sheet_to_json(XLSX.read(files[name(/\.xlsx$/)]).Sheets['Krojna lista'], { header: 1 }) as string[][];
  expect(xl[0]).toEqual(expect.arrayContaining(['Poz.', 'Deo', 'Materijal']));
  expect(xl.map(r => r[0])).toContain('D1 · ugaoni 1100');
  expect(xl.map(r => r[0])).toContain('G1 · gornji 600');
  expect((await PDFDocument.load(files[name(/^krojna-lista.*\.pdf$/)])).getPageCount()).toBeGreaterThan(1);

  // stored with the project (signed out it lives in the tab): leaving the page and coming back keeps the choice
  await go(page, '/ponuda'); await go(page, '/krojna-lista');
  await expect(page.getByRole('region', { name: 'Slanje' }).getByLabel('Šta šaljem')).toContainText('Delovi (2 od 4 ploče)');
});
