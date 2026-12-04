// Projekti redesign (design Projekti / ProjektiTabela, user 2026-12-02: "tabelarno i kao kartice … samo ukupni progress"):
// filters with counts by status, search, Kartice | Tabela kept in the user's prefs on the server, a click opens the project.
// Needs the local API (apps/api on :3100) and MongoDB; skipped when it is not running.
import { expect, test } from '@playwright/test';
import { API, browserWith, workshopOwner } from './api';
import { fromDataModel } from 'engine';
import { example } from './util';

test.beforeAll(async () => {
  test.skip(!(await fetch(`${API}/health`).then(r => r.ok, () => false)), 'local API not running');
});

test('filters, search, Kartice | Tabela remembered, row opens the project', async ({ browser }) => {
  const shop = await workshopOwner();
  const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${shop.accessToken}` };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id as string;
  const add = (name: string, customer: string, marks?: object) => fetch(`${API}/organizations/${org}/projects`, {
    method: 'POST', headers: auth,
    body: JSON.stringify({ name, customer, data: { ...fromDataModel(example()), id: `p-${customer.length}-${name.length}`, name, customer, ...(marks && { marks }) } }),
  });
  await add('Kuhinja', 'Marko Petrović');
  await add('Stan Vračar · kuhinja', 'Milica Đorđević', { offerSent: true });
  await add('Čajna kuhinja', 'Hotel Morava d.o.o.', { offerSent: true, offerAccepted: true });
  const page = await browserWith(browser, shop, {}, '/projekti');
  await expect(page.getByRole('article', { name: 'Marko Petrović' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('region', { name: 'Nastavi gde si stao' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Koraci' })).toHaveCount(0); // no step dots any more
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/projekti-kartice.png`, fullPage: true });

  const tabs = page.getByRole('tablist', { name: 'Filter projekata' });
  await expect(tabs.getByRole('tab', { name: /Ponuda poslata/ })).toContainText('1');
  await tabs.getByRole('tab', { name: /Završeni/ }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('article', { name: 'Hotel Morava d.o.o.' })).toContainText('Završen');
  await tabs.getByRole('tab', { name: /Svi/ }).click();
  await page.getByRole('searchbox', { name: 'Pretraga projekata' }).fill('vračar');
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('searchbox', { name: 'Pretraga projekata' }).fill('');

  await page.getByRole('tab', { name: 'Tabela' }).click();
  const rows = page.getByRole('row');
  await expect(rows).toHaveCount(4); // header + 3
  await page.getByRole('button', { name: 'Kupac' }).click(); // sort by customer
  await expect(rows.nth(1)).toContainText('Hotel Morava');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/projekti-tabela.png`, fullPage: true });
  await page.waitForTimeout(1500); // prefs are saved to the server after a short pause
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Tabela' })).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });
  await page.getByRole('row', { name: /Milica Đorđević/ }).click();
  await expect(page).toHaveURL(/\/projekat/);
});

// Rename (design ProjekatNaziv): pencil on a card opens a dialog (not the project); empty name blocks Sačuvaj; Esc drops the edit;
// Sačuvaj renames on Projekti, in the project bar and on the server.
test('rename project and customer: pencil, validation, Esc, Sačuvaj', async ({ browser }) => {
  const shop = await workshopOwner();
  const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${shop.accessToken}` };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id as string;
  await fetch(`${API}/organizations/${org}/projects`, { method: 'POST', headers: auth,
    body: JSON.stringify({ name: 'Kuhinja', customer: 'Marko Petrović', data: { ...fromDataModel(example()), id: 'p-rename', name: 'Kuhinja', customer: 'Marko Petrović' } }) });
  const page = await browserWith(browser, shop, {}, '/projekti');
  const card = page.getByRole('article', { name: 'Marko Petrović' });
  await card.getByRole('button', { name: /^Uredi naziv i kupca/ }).click();
  await expect(page).toHaveURL(/\/projekti/); // the pencil does not open the project
  const dlg = page.getByRole('dialog');
  const name = dlg.getByRole('textbox', { name: /Naziv projekta/ });
  const save = dlg.getByRole('button', { name: 'Sačuvaj' });
  await expect(save).toBeDisabled(); // nothing changed yet
  await name.fill('   ');
  await expect(dlg.getByRole('alert')).toHaveText('Upiši naziv projekta.');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(save).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(card).toContainText('Kuhinja'); // dropped
  await card.getByRole('button', { name: /^Uredi naziv i kupca/ }).click();
  await name.fill('  Kuhinja   Novi Sad ');
  await dlg.getByRole('textbox', { name: /Kupac/ }).fill('Ana Petrović');
  await save.click();
  const renamed = page.getByRole('article', { name: 'Ana Petrović' });
  await expect(renamed).toContainText('Kuhinja Novi Sad');
  await renamed.click();
  await expect(page.getByRole('button', { name: 'Uredi naziv projekta i kupca' })).toHaveText('Kuhinja Novi Sad · Ana Petrović');
  // project bar: pencil opens the popover, Sačuvaj shows ✓ Sačuvano
  await page.getByRole('button', { name: 'Uredi naziv i kupca', exact: true }).click();
  await page.getByRole('textbox', { name: /Naziv projekta/ }).fill('Kuhinja NS');
  await page.getByRole('textbox', { name: /Naziv projekta/ }).press('Enter');
  await expect(page.getByRole('status').filter({ hasText: '✓ Sačuvano' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Uredi naziv projekta i kupca' })).toContainText('Kuhinja NS');
  await expect.poll(async () => (await fetch(`${API}/organizations/${org}/projects`, { headers: auth }).then(r => r.json())).find((p: { clientId: string }) => p.clientId === 'p-rename')?.name, { timeout: 10_000 }).toBe('Kuhinja NS');
});
