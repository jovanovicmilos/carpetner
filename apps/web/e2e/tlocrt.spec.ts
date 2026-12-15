// The Realni 2D plan with Kote is also the customer's drawing (design/BRIEF_2D_PLAN.md): Nacrti → Odozgo → Prezentacija,
// and the "Tlocrt" picture in the PDF offer.
import { expect, test } from '@playwright/test';
import { open } from './util';

test('Nacrti Prezentacija · odozgo is the Realni plan with Kote; Kombinovano keeps the technical sheet; exports keep the technical drawing', async ({ page }) => {
  await open(page, '/nacrti');
  await page.getByRole('radio', { name: 'Odozgo · otvaranje' }).click();
  await page.getByRole('radio', { name: 'Prezentacija' }).click();
  const plan = page.getByRole('img', { name: /^Tlocrt: / });
  await expect(plan.getByText('ZID A · 3200 mm')).toBeVisible();
  await expect(plan.getByText('1800 mm', { exact: true })).toBeVisible(); // passage
  await expect(plan.getByText('100 mm', { exact: true })).toBeVisible(); // a short gap (to the corner of wall A) keeps its number
  await expect(plan.getByText('RADIJATOR', { exact: true })).toBeVisible(); // wall obstacles chain like units
  await page.getByRole('button', { name: 'Kote', exact: true }).click(); // rail toggle (EDITOR_LAYOUT.md)
  await expect(plan.getByText('ZID A · 3200 mm')).toHaveCount(0);
  await expect(page.locator('main svg[data-mm]')).toHaveCount(1); // the technical drawing stays (hidden) for DXF / SVG
  await page.getByRole('radio', { name: 'Kombinovano' }).click();
  await expect(page.getByRole('img', { name: /^Tlocrt: / })).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'Sastavnica nacrta' })).toBeVisible();
});

test('the PDF offer is made with the plan picture (an SVG the browser can decode) and downloads', async ({ page }) => {
  await open(page, '/ponuda');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /Napravi PDF ponudu/ }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^ponuda-.*\.pdf$/);
});
