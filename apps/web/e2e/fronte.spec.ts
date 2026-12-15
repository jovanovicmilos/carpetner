// Fronts in more decors (user 2026-12-02, design Pogled3DDvaDekora / FronteDekori): 3D → Izgled za kupca → Fronte →
// Kombinacija; each decor reaches the cut list (own card, own kant) and the quote; one unit can keep its own decor (◆).
import { expect, test } from '@playwright/test';
import { example, go, open, stackOnG1 } from './util';

test('Kombinacija: donji + visoki oak, gornji white → two front boards with their own kant in Krojna lista and Ponuda', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await open(page, '/3d');
  const look = page.getByRole('complementary', { name: 'Izgled za kupca' });
  await expect(look.getByText('1 dekor fronti')).toBeVisible();
  await look.getByRole('tab', { name: 'Kombinacija' }).click();
  await look.getByRole('button', { name: 'Dvobojno: donji i visoki · gornji' }).click();
  await expect(look.getByRole('button', { name: 'Dvobojno: donji i visoki · gornji' })).toHaveAttribute('aria-pressed', 'true');
  await expect(look.getByText('2 dekora fronti')).toBeVisible();
  await expect(look.getByRole('button', { name: 'Donji: Hrast prirodni' })).toHaveAttribute('aria-pressed', 'true');
  await expect(look.getByRole('button', { name: 'Gornji: Bela mat' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('radio', { name: 'Realni prikaz' }).click();
  await expect(page.locator('main canvas')).toBeVisible();

  await go(page, '/krojna-lista');
  const oak = page.getByText('Iverica 18 hrast Halifax H1180 · fronte').first().locator('..');
  await expect(oak).toContainText('kant 2:');
  await expect(oak).toContainText('donji + visoki');
  await expect(page.getByText('MDF 19 lak mat bela · fronte').first().locator('..')).toContainText('gornji');

  await go(page, '/ponuda');
  await expect(page.getByText('Iverica 18 hrast Halifax H1180 — fronte (ploča)')).toBeVisible();
  await expect(page.getByText('Kantovanje ABS 2 · H1180 (sa kantom)')).toBeVisible();
  expect(errors).toEqual([]);
});

test('one unit with its own decor (◆): a group change leaves it; „Kao grupa“ brings it back', async ({ page }) => {
  await open(page, '/element/G1');
  const field = page.getByRole('combobox', { name: 'Dekor fronte' });
  await expect(field).toContainText('Kao grupa · Gornji');
  await field.click();
  await page.getByRole('option', { name: 'Iverica 18 bela W980' }).click(); // the carcass board, always in the example
  await expect(page.getByText('◆ sopstveni dekor')).toBeVisible();
  const own = await field.textContent();
  await go(page, '/nacrti'); // the unit number on the drawings carries ◆ too
  await expect(page.locator('svg text', { hasText: /^G1 ◆$/ }).first()).toBeVisible();

  await go(page, '/3d');
  await page.getByRole('tab', { name: 'Kombinacija' }).click();
  await page.getByRole('button', { name: 'Gornji: Orah' }).click();
  await go(page, '/element/G1');
  await expect(page.getByRole('combobox', { name: 'Dekor fronte' })).toHaveText(own!); // kept its own
  await go(page, '/element/G2');
  await expect(page.getByRole('combobox', { name: 'Dekor fronte' })).toContainText('Kao grupa · Gornji — Iverica 18 orah H3734');

  await go(page, '/element/G1');
  await page.getByRole('combobox', { name: 'Dekor fronte' }).click();
  await page.getByRole('option', { name: /^Kao grupa/ }).click();
  await expect(page.getByRole('combobox', { name: 'Dekor fronte' })).toContainText('Kao grupa · Gornji — Iverica 18 orah H3734');
  await expect(page.getByText('◆ sopstveni dekor')).toHaveCount(0);
});

test('group Iznad (user 2026-12-03, design Pogled3DIznad): follows Gornji until picked, then its own decor in Krojna lista and Ponuda', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await open(page, '/projekat');
  await stackOnG1(page);
  await expect(page.getByText('grupa Iznad')).toBeVisible(); // Prostor → Izabrano → Dekor fronte
  await expect(page.getByText('Prati dekor grupe Iznad (elementi iznad gornjih)')).toBeVisible();
  await go(page, '/3d');
  const look = page.getByRole('complementary', { name: 'Izgled za kupca' });
  await look.getByRole('tab', { name: 'Kombinacija' }).click();
  await expect(look.getByText('Iznad · G5')).toBeVisible();
  await expect(look.getByText(/· prati Gornji/)).toBeVisible();
  // a Gornji change takes Iznad along while it follows
  await look.getByRole('button', { name: 'Gornji: Kašmir mat' }).click();
  await expect(look.getByRole('button', { name: 'Iznad: Kašmir mat' })).toHaveAttribute('aria-pressed', 'true');
  // its own decor: Gornji no longer moves it
  await look.getByRole('button', { name: 'Iznad: Antracit mat' }).click();
  await expect(look.getByText(/· prati Gornji/)).toHaveCount(0);
  await look.getByRole('button', { name: 'Gornji: Bela mat' }).click();
  await expect(look.getByRole('button', { name: 'Iznad: Antracit mat' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('radio', { name: 'Realni prikaz' }).click();
  await expect(page.locator('main canvas')).toBeVisible();

  await go(page, '/krojna-lista');
  await expect(page.getByText('Iverica 18 antracit U961 · fronte').first().locator('..')).toContainText('iznad');
  await go(page, '/ponuda');
  await expect(page.getByText('Iverica 18 antracit U961 — fronte (ploča)')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a unit added from the library takes its group decor and carcass (user 2026-12-11: Ugaoni gornji had the default decor)', async ({ page }) => {
  const p = example();
  p.materials['mdf19-lak-bela'] = { ...p.materials['iv18-u708'], id: 'mdf19-lak-bela', name: 'MDF 19 lak mat bela', thickness: 19, kind: 'mdf' };
  p.elements = p.elements.filter((e: { id: string }) => e.id !== 'G1').map((e: Record<string, unknown>) =>
    e.kind === 'wall' ? { ...e, materials: { ...(e.materials as object), front: 'mdf19-lak-bela', carcass: 'iv18-u708' } } : e);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/projekat', p);
  await page.getByPlaceholder(/Traži/).fill('ugaoni');
  const plan = page.locator('svg[aria-label^="Tlocrt"]');
  const d1 = (await plan.locator('g', { has: page.locator('title', { hasText: /^D1 · / }) }).last().boundingBox())!, b = (await plan.boundingBox())!;
  await page.getByRole('button', { name: /^Ugaoni slepi gornji/ }).dragTo(plan, { targetPosition: { x: d1.x - b.x + 10, y: d1.y - b.y + 10 } });
  await expect(plan.locator('title', { hasText: /^G1 · / })).toHaveCount(1);

  await go(page, '/krojna-lista');
  // dropped over G2 it stacks on it (Iznad); before the fix its doors were the default U708, not the wall units' white
  await expect(page.getByText('MDF 19 lak mat bela · fronte').first().locator('..')).toContainText('gornji + iznad');
  await go(page, '/element/G1');
  await expect(page.getByRole('combobox', { name: 'Korpus', exact: true })).toContainText('U708');
});

test('a unit with another decor than its group but no ◆ (added before 2026-12-11) shows as its own; „Kao grupa“ fixes it', async ({ page }) => {
  const p = example();
  p.materials['mdf19-lak-bela'] = { ...p.materials['iv18-u708'], id: 'mdf19-lak-bela', name: 'MDF 19 lak mat bela', thickness: 19, kind: 'mdf' };
  p.elements = p.elements.map((e: Record<string, unknown>) => e.kind === 'wall' && e.id !== 'G4' ? { ...e, materials: { ...(e.materials as object), front: 'mdf19-lak-bela' } } : e);
  await open(page, '/element/G4', p);
  const field = page.getByRole('combobox', { name: 'Dekor fronte' });
  await expect(field).toHaveText('Iverica 18 siva U708');
  await expect(page.getByText('◆ sopstveni dekor')).toBeVisible();
  await field.click();
  await page.getByRole('option', { name: /^Kao grupa/ }).click();
  await expect(field).toContainText('Kao grupa · Gornji — MDF 19 lak mat bela');
  await expect(page.getByText('◆ sopstveni dekor')).toHaveCount(0);
});
