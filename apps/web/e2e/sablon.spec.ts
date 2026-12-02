// Konfigurator → Sačuvaj kao šablon: the dialog saves the element into Moji šabloni, which the Prostor library shows.
import { expect, test } from '@playwright/test';
import { go, open } from './util';

test('Sačuvaj kao šablon → shows in Prostor under Moji šabloni', async ({ page }) => {
  await open(page, '/prilagodjeni');
  await page.getByRole('button', { name: 'Sačuvaj kao šablon' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox').fill('Test šablon 123');
  await dlg.getByRole('button', { name: /^Sačuvaj/ }).last().click();
  await expect(page.getByText('„Test šablon 123" je sačuvan u Moji šabloni')).toBeVisible();
  await go(page, '/projekat');
  await expect(page.getByRole('button', { name: /Test šablon 123/ })).toBeVisible();
});
