// Ugaoni L („Г“, user 2026-12-04, design UgaoniL): library card in Donji, only into a corner, its own drawing on the plan.
import { expect, test, type Page } from '@playwright/test';
import { example, open } from './util';

/** Petrović with D1 as an L 900 × 900 (wall A units 200 back, D6 out, D5 at 900 on wall B: arm B takes 1500…2400 of wall B). */
export const withL = () => {
  const p = example();
  p.elements = p.elements.filter((e: { id: string }) => e.id !== 'D6').map((e: Record<string, unknown>) =>
    e.id === 'D1' ? { ...e, kind: 'corner-l', width: 900, armB: 900, blindWidth: undefined, hinge: undefined, doors: undefined }
    : e.id === 'D5' ? { ...e, offset: 900 } : e.wallId === 'A' && e.kind !== 'wall' && (e.offset as number) >= 1100 ? { ...e, offset: (e.offset as number) - 200 } : e);
  return p;
};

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

test('Element D1 · Ugaoni L: arms change the parts and the unfolded front drawing; a short arm warns, side door switches arms', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, '/element/D1', withL());
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('D1 · Ugaoni L (Г)');
  const drawing = page.getByRole('img', { name: 'Fronte razvijene: krilo na krilo i krilo uz bok' });
  await expect(drawing).toContainText('716 × 319');
  await expect(drawing).toContainText('716 × 337');
  const row = (name: string) => page.getByRole('row').filter({ hasText: name }).first();
  await expect(row('Pod (L)')).toContainText('882');
  const a = page.getByRole('textbox', { name: 'Krak A' });
  await a.fill('800'); await a.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Krak A 800 je kraći od 860' })).toContainText('krilo bi bilo 237 mm');
  await expect(drawing).toContainText('716 × 237');
  await a.fill('900'); await a.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Krak A' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Na kraju kraka B' }).click();
  await expect(row('Krilo uz bok')).toContainText('šarke 170° · krak B');
});

test('Pogled na zid: A shows arm B in section next to the side door, B the same unit mirrored with the bi-fold door', async ({ page }) => {
  await open(page, '/zid/A', withL());
  await expect(page.locator('svg').filter({ hasText: 'u preseku' }).first()).toContainText('krak B');
  await page.getByRole('tab', { name: /Zid B/ }).click();
  await expect(page.locator('svg').filter({ hasText: 'u preseku' }).first()).toContainText('krak A');
  await expect(page.locator('svg').filter({ hasText: 'u preseku' }).first()).toContainText('D1');
});

test('Krojna lista: an L piece is one row of full size with the L mark and the cutout note', async ({ page }) => {
  await open(page, '/krojna-lista', withL());
  const row = page.getByRole('region', { name: 'Spisak delova' }).getByRole('row', { name: /Pod \(L\)/ }).first();
  await expect(row.getByRole('img', { name: 'L komad' })).toBeVisible();
  await expect(row).toContainText('L — izrez 322 × 322');
  await expect(row).toContainText('882');
  await expect(row).toContainText('0,8 na izrezu');
});

test('Brzi start: Ugaoni element choice for L kitchens builds the kitchen with an Ugaoni L', async ({ page }) => {
  await page.goto('/brzi-start');
  const group = page.getByRole('radiogroup', { name: 'Ugaoni element' });
  await expect(group.getByRole('radio', { name: /Sa slepim delom/ })).toHaveAttribute('aria-checked', 'true');
  await group.getByRole('radio', { name: /Ugaoni L \(Г\)/ }).click();
  await expect(group.getByRole('radio', { name: /Ugaoni L \(Г\)/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('img', { name: /^Osnova/ })).toContainText('ugaoni L');
});

/** Petrović without G1: the corner of walls A and B is free above D1 for a wall L. */
const noG1 = () => { const p = example(); p.elements = p.elements.filter((e: { id: string }) => e.id !== 'G1'); return p; };

test('Biblioteka → Gornji: Ugaoni L gornji card 600 × 600 goes into the corner over D1, drawn dashed as „gornji ugaoni L“', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/projekat', noG1());
  await page.getByPlaceholder(/Traži/).fill('ugaoni');
  const card = page.getByRole('button', { name: /^Ugaoni L gornji \(Г\)/ });
  await expect(card).toContainText('600 × 600');
  await expect(page.getByRole('button', { name: /^Ugaoni slepi gornji/ })).toContainText('800');
  // drop just inside D1's corner (D1 = the blind corner unit at the start of wall A)
  const d1 = (await plan(page).locator('g', { has: page.locator('title', { hasText: /^D1 · / }) }).last().boundingBox())!, b = (await plan(page).boundingBox())!;
  await card.dragTo(plan(page), { targetPosition: { x: d1.x - b.x + 10, y: d1.y - b.y + 10 } });
  await expect(plan(page).locator('title', { hasText: 'G1 · gornji ugaoni L 600 × 600' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Sve je u redu' })).toBeVisible(); // in the corner: no check fires
});

test('Element · Ugaoni L gornji: L parts at depth 320, Od poda field, hangers instead of legs', async ({ page }) => {
  const p = example();
  p.elements = p.elements.map((e: Record<string, unknown>) => e.id === 'G1' ? { ...e, armB: 600 } : e);
  await open(page, '/element/G1', p);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('G1 · Ugaoni L gornji (Г)');
  const row = (name: string) => page.getByRole('row').filter({ hasText: name }).first();
  await expect(row('Pod (L)')).toContainText('582');
  await expect(row('Krilo uz bok')).toContainText('277');
  await expect(page.getByRole('textbox', { name: 'Od poda (donja ivica)' })).toBeVisible();
  await expect(page.getByText('2 para vešaljki (po jedan na svakom zidu)')).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Krak' })).toHaveCount(0); // 600 ≥ 320 + 250
});
