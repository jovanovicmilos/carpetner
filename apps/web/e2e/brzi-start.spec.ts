// Brzi start shapes (user 2026-12-02: "kad odaberem P kuhinju izbaci da mi treba duži zid A svaki put"): picking a shape
// grows wall A to the shortest the shape fits on, so the example loads without an error.
import { expect, test } from '@playwright/test';

test('U shape loads without "Zid A je prekratak": wall A grows to 3600', async ({ page }) => {
  await page.goto('/brzi-start');
  await page.getByRole('button', { name: /U oblik/ }).click();
  await expect(page.getByText(/prekratak/)).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /^Zid A \(sa vodom\)/ })).toHaveValue('3600');
  await page.getByRole('button', { name: /Ugaona/ }).click(); // a longer wall A stays as it is
  await expect(page.getByRole('textbox', { name: /^Zid A \(sa vodom\)/ })).toHaveValue('3600');
});
