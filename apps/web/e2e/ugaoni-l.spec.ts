// Ugaoni L („Г“, user 2026-12-04, design UgaoniL): library card in Donji, only into a corner, its own drawing on the plan.
import { expect, test, type Page } from '@playwright/test';
import { open } from './util';

const plan = (page: Page) => page.locator('svg[aria-label^="Tlocrt"]');
/** Drops the library card at a point of the viewport (HTML5 drag and drop onto the plan). */
async function drop(page: Page, x: number, y: number) {
  const b = (await plan(page).boundingBox())!;
  await page.getByRole('button', { name: /^Ugaoni L \(Г\)/ }).dragTo(plan(page), { targetPosition: { x: x - b.x, y: y - b.y } });
}

test('Biblioteka → Donji: Ugaoni L card; dropped away from a corner nothing is added, in a corner it is', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/projekat');
  await page.getByPlaceholder(/Traži/).fill('ugaoni');
  await expect(page.getByRole('button', { name: /^Ugaoni L \(Г\)/ })).toContainText('900 × 900');
  const before = await plan(page).getAttribute('aria-label');

  await drop(page, 620, 470); // middle of the room
  await expect(page.getByRole('status').filter({ hasText: 'Ugaoni L ide u ugao dva zida — prevuci ga do ugla.' })).toBeVisible();
  expect(await plan(page).getAttribute('aria-label')).toBe(before);

  await drop(page, 870, 330); // top right: the corner of walls A and C
  await expect(plan(page)).toHaveAttribute('aria-label', /D7 ugaoni L 900/);
  await expect(plan(page).locator('title', { hasText: 'D7 · ugaoni L 900 × 900' })).toHaveCount(1);
});
