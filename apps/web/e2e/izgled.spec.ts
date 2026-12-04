// 3D look (user 2026-12-02): floors to choose (parquet, herringbone, tiles) and the worktop up the wall, which is ordered
// and priced with the worktops (Krojna lista card, quote line).
import { expect, test } from '@playwright/test';
import { go, open } from './util';

test('pick a tiled floor and put the worktop on wall A: drawn in 3D, listed in Krojna lista', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await open(page, '/3d');
  await page.getByRole('radio', { name: 'Realni prikaz' }).click().catch(() => {});
  for (const n of ['Hrast parket', 'Riblja kost', 'Bele pločice', 'Bež pločice 30 × 60']) await expect(page.getByRole('button', { name: n, exact: true })).toBeVisible();
  // user 2026-12-04: white floor and walls (and shades) to pick; the default stays Topla bela / Hrast parket
  await expect(page.getByRole('button', { name: 'Topla bela', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Hrast parket', exact: true })).toHaveAttribute('aria-pressed', 'true');
  for (const n of ['Beli pod', 'Bela']) {
    await page.getByRole('button', { name: n, exact: true }).click();
    await expect(page.getByRole('button', { name: n, exact: true })).toHaveAttribute('aria-pressed', 'true');
  }
  await page.getByRole('button', { name: 'Riblja kost', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Riblja kost', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Bele pločice', exact: true }).click();
  const wallA = page.getByRole('group', { name: 'Radna ploča na zidu' }).getByRole('switch').first();
  await expect(page.getByText('Dodaj radnu ploču na zid A')).toBeVisible();
  await page.getByText('Dodaj radnu ploču na zid A').click();
  await expect(wallA).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('main canvas')).toBeVisible();

  await go(page, '/krojna-lista');
  // wall A: beside the window, under it to the sill, beside it = 3 pieces, 3260 mm on one 4100 board
  const card = page.getByText('Radne ploče (zid) 10 mm · dekor radne ploče').locator('..');
  await expect(card).toContainText('1 ploča');
  await expect(card).toContainText('4100 × 640 · 3 kom');
  await expect(page.getByText('Zidna lajsna za radnu ploču + završeci')).toBeVisible(); // still there for wall B
  expect(errors).toEqual([]);
});
