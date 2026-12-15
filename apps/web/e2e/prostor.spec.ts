// Prostor (2D editor): replacing the room asks first and can be undone; Esc cancels placing; double click opens the Konfigurator
// and its back returns here; the library hover shows the unit in 3D.
import { expect, test } from '@playwright/test';
import { example, go, open } from './util';

const menu = async (page: import('@playwright/test').Page, item: string) => {
  await page.getByRole('button', { name: 'Projekat' }).click();
  await page.getByRole('menuitem', { name: item }).click();
};

test('Novi prazan prostor: dialog, Otkaži keeps the room, Da empties it, Poništi brings it back', async ({ page }) => {
  await open(page, '/projekat');
  await menu(page, 'Novi prazan prostor');
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Otkaži' }).click();
  await expect(page.getByRole('img', { name: /\bD5 \S+ 600\b/ })).toBeVisible();
  await menu(page, 'Novi prazan prostor');
  await page.getByRole('button', { name: 'Da, izbriši i počni ispočetka' }).click();
  await expect(page.getByRole('img', { name: /\bD5 \S+ 600\b/ })).toHaveCount(0);
  await page.getByRole('status').getByRole('button', { name: 'Poništi' }).click();
  await expect(page.getByRole('img', { name: /\bD5 \S+ 600\b/ })).toBeVisible();
});

test('Učitaj primer asks first too', async ({ page }) => {
  await open(page, '/projekat');
  await menu(page, 'Učitaj primer');
  await expect(page.getByRole('alertdialog')).toContainText('Učitati primer?');
});

test('Esc cancels placing an obstacle from the library', async ({ page }) => {
  await open(page, '/projekat');
  await page.getByRole('tab', { name: 'Prepreke' }).click();
  const item = page.getByRole('button', { name: /^Radijator/ });
  await item.click();
  await expect(item).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(item).toHaveAttribute('aria-pressed', 'false');
});

test('double click on a unit opens it in the Konfigurator; back returns to Prostor', async ({ page }) => {
  await open(page, '/projekat');
  await page.getByRole('radio', { name: 'Tehnički prikaz' }).click(); // its unit labels are the click targets
  await page.waitForTimeout(500);
  // the label text lets clicks through; click the unit body just under it (select first, then double click)
  const b = (await page.locator('svg text', { hasText: /^D2/ }).first().boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height + 20);
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height + 20);
  await expect(page).toHaveURL(/prilagodjeni\?element=D2&iz=prostor/);
  await page.getByRole('link', { name: 'Prostor' }).first().click();
  await expect(page).toHaveURL(/\/projekat$/);
});

test('library: hover a unit → its 3D card', async ({ page }) => {
  await open(page, '/projekat');
  await page.getByRole('button', { name: /Fiokar 2 fioke/ }).first().hover();
  await expect(page.locator('[data-slot="hover-card-content"]')).toContainText('Fiokar 2 fioke');
  await expect(page.locator('[data-slot="hover-card-content"] canvas')).toHaveCount(1);
});

test('2D plan: Realni + Kote by default, Tehnički and Kote off are remembered', async ({ page }) => {
  await open(page, '/projekat');
  const plan = page.locator('[data-plan="1"] svg').first();
  await expect(plan.getByText('ZID A · 3200 mm')).toBeVisible();
  await expect(plan.getByText('1800 mm', { exact: true })).toBeVisible(); // passage in front of wall A
  await page.getByRole('button', { name: 'cm', exact: true }).click(); // the mm / cm setting applies to Realni too
  await expect(plan.getByText('ZID A · 320,0 cm')).toBeVisible();
  await expect(plan.getByText('180,0 cm', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'mm', exact: true }).click();
  await expect(page.getByText('RADNA PLOČA', { exact: true })).toBeVisible(); // legend strip
  await page.getByRole('radio', { name: 'Tehnički prikaz' }).click();
  await expect(plan.getByText('1800', { exact: true })).toBeVisible();
  await expect(page.getByText('D5 · 600')).toBeVisible();
  await page.getByRole('button', { name: 'Kote i prolazi' }).click();
  await expect(plan.getByText('1800', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: /Nacrti/ }).first().click();
  await page.goBack();
  await expect(page.getByRole('radio', { name: 'Tehnički prikaz' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Kote i prolazi' })).toHaveAttribute('aria-pressed', 'false');
});

test('element iznad: a wall unit gets a second one on top up to the ceiling (klapna), no overlap warning', async ({ page }) => {
  await open(page, '/projekat');
  await page.getByRole('radio', { name: 'Tehnički prikaz' }).click();
  await page.waitForTimeout(500);
  const b = (await page.locator('svg text', { hasText: /^G1/ }).first().boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height + 8);
  const bar = page.getByRole('toolbar', { name: 'Akcije za izabrano' });
  await expect(bar).toContainText('G1');
  await bar.getByRole('button', { name: 'Dodaj element iznad (do plafona, klapna)' }).click();
  await expect(bar).toContainText('G5');
  await page.screenshot({ path: 'test-results/stack-plan.png' });
  // the new unit: on top of G1, up to the ceiling, one lift-up front
  await expect(page.getByText('Sve je u redu')).toBeVisible(); // stacked is not "G1 i G5 se preklapaju"
  await expect(page.getByRole('group', { name: 'Strana otvaranja' })).toHaveCount(0); // a klapna has no Levo / Desno
  // it stands on G1 (no "Od poda" of its own) and may be narrower than G1
  await expect(page.getByText(/Stoji na G1/)).toBeVisible();
  await expect(page.getByLabel('Od poda (donja ivica)')).toHaveCount(0);
  await page.getByRole('radiogroup', { name: 'Brzi izbor širine' }).getByRole('radio', { name: '400' }).click();
  await expect(page.getByText(/Stoji na G1.*0–400 od početka zida/)).toBeVisible();
  // its own unit: deeper than G1, it stands out in front (user: "da može da izađe 20 cm napred")
  const dub = page.getByLabel('Dubina (mm)');
  await dub.fill('520'); await dub.press('Enter');
  await expect(page.getByText('Dubina 520 · Zid A')).toBeVisible();
  await expect(page.getByText('Sve je u redu')).toBeVisible();
  // G1 stays selectable on the plan: its front half (G5 takes clicks at the wall and where it stands out)
  await page.keyboard.press('Escape');
  await page.mouse.click(b.x + b.width / 2, b.y + b.height + 22); // inside G1 (front half), at the fitted zoom
  await expect(bar).toContainText('G1');
  await go(page, '/element/G5');
  await expect(page.getByText('Fronta kip').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/stack-element.png', fullPage: true });
  await go(page, '/zid/A');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/stack-wall.png' });
  await go(page, '/3d');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/stack-3d.png' });
});

test('a wall unit dropped from the library where a wall unit hangs goes on top of it, cut to the ceiling', async ({ page }) => {
  await open(page, '/projekat');
  await page.getByRole('radio', { name: 'Tehnički prikaz' }).click();
  await page.waitForTimeout(500);
  const g3 = (await page.locator('svg text', { hasText: /^G3/ }).first().boundingBox())!;
  const plan = page.locator('svg').filter({ has: page.locator('text', { hasText: /^G3/ }) }).first(), box = (await plan.boundingBox())!;
  const card = page.getByText('Gornji 1 krilo', { exact: true }).first();
  await card.scrollIntoViewIfNeeded();
  await card.dragTo(plan, { targetPosition: { x: g3.x + g3.width / 2 - box.x, y: g3.y + g3.height + 6 - box.y } });
  const bar = page.getByRole('toolbar', { name: 'Akcije za izabrano' });
  await expect(bar).toContainText('G5');
  await expect(page.getByText(/Stoji na G3 \(od njegovog vrha do plafona\)/)).toBeVisible();
  await expect(page.getByText('Sve je u redu')).toBeVisible(); // stacked, not "G3 i G5 se preklapaju"
});

test('Novi projekat → Prazan plan opens an empty room ready to draw walls (it used to open a blank page)', async ({ page }) => {
  await open(page, '/brzi-start'); // even with another project open
  await page.getByRole('tab', { name: 'Prazan plan' }).click();
  await expect(page).toHaveURL(/\/projekat$/);
  await expect(page.getByText('Novi prostor').first()).toBeVisible();
  await expect(page.getByText(/prvi ugao prostorije/)).toBeVisible(); // wall drawing is on
});

test('right sidebar resizes up to half the screen; selection = floating card beside it; closed library = 56 px rail', async ({ page }) => {
  await open(page, '/projekat');
  const lib = page.locator('aside[aria-label="Biblioteka"]'), handle = page.getByRole('separator', { name: 'Širina biblioteke' });
  const w0 = (await lib.boundingBox())!.width;
  const h = (await handle.boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + 200); await page.mouse.down();
  await page.mouse.move(h.x - 2000, h.y + 200, { steps: 4 }); await page.mouse.up();
  const vw = page.viewportSize()!.width, w1 = (await lib.boundingBox())!.width;
  expect(w1).toBeGreaterThan(w0 + 100);
  expect(w1).toBeLessThanOrEqual(Math.round(vw / 2) + 1);
  await go(page, '/3d'); await go(page, '/projekat'); // a preference (on the server when signed in, the tab when not)
  await expect.poll(async () => Math.round((await lib.boundingBox())?.width ?? 0)).toBe(Math.round(w1)); // remembered
  await page.getByRole('radio', { name: 'Tehnički prikaz' }).click();
  await page.waitForTimeout(500);
  const b = (await page.locator('svg text', { hasText: /^G1/ }).first().boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height + 8);
  const insp = page.getByRole('complementary', { name: 'Svojstva izabranog' }), plan = (await page.locator('[data-plan="1"]').boundingBox())!;
  const ib = (await insp.boundingBox())!, lb = (await lib.boundingBox())!;
  // design MainIzabrano (user 2026-12-04): a 300 px card, 8 px off the Biblioteka, under the Projekat button, above the bottom row
  expect(Math.round(ib.width)).toBe(300);
  expect(Math.round(lb.x - (ib.x + ib.width))).toBe(8);
  expect(Math.round(ib.y - plan.y)).toBe(60);
  expect(ib.y + ib.height).toBeLessThan(plan.y + plan.height - 40);
  await expect(insp.locator('div.sticky').first()).toHaveCSS('background-color', 'rgb(226, 239, 230)');
  await page.screenshot({ path: 'test-results/insp-full.png' });
  // closed: a 56 px rail; a group button opens the library on its tab
  await page.getByRole('button', { name: 'Suzi biblioteku' }).click();
  const rail = page.getByRole('complementary', { name: 'Biblioteka (sklopljena)' });
  expect(Math.round((await rail.boundingBox())!.width)).toBe(56);
  await page.screenshot({ path: 'test-results/insp-rail.png' });
  await rail.getByRole('button', { name: 'Biblioteka: prepreke i instalacije' }).click();
  await expect(lib.getByRole('tab', { name: 'Prepreke' })).toHaveAttribute('aria-selected', 'true');
});

test('Prepreke: free-standing fridge cards (60 / 70 / side by side 91) go onto a wall with their name and size', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/projekat');
  await page.getByRole('tab', { name: 'Prepreke' }).click();
  for (const n of ['Frižider 60 × 186', 'Frižider 60 × 203', 'Frižider 70 × 203']) await expect(page.getByRole('button', { name: n, exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Frižider dvokrilni \(side by side\) 91/ }).click();
  const plan = page.locator('svg[aria-label^="Tlocrt"]');
  const d1 = (await plan.locator('g', { has: page.locator('title', { hasText: /^D1 · / }) }).last().boundingBox())!;
  await page.mouse.click(d1.x + d1.width / 2, d1.y + 4); // on wall A, by D1
  await expect(plan.locator('title', { hasText: /^Frižider dvokrilni 91 \S+ · 910×705$/ })).toHaveCount(1);
});

test('Donji elementi off (design KoteGornji): lower units leave the plan, Kote measure the wall units with the GORNJI tag, no passages', async ({ page }) => {
  await open(page, '/projekat');
  const plan = page.getByRole('img', { name: /^Tlocrt: / }), low = page.getByRole('button', { name: 'Prikaži donje elemente' });
  await expect(plan.getByText('2600 mm', { exact: true })).toBeVisible(); // passage in front of wall B
  await expect(plan.getByText('1200 mm', { exact: true })).toHaveCount(0);
  await low.click();
  await expect(low).toHaveAttribute('aria-pressed', 'false');
  await expect(plan.getByText('1200 mm', { exact: true })).toBeVisible(); // free space between G2 and G3
  await expect(plan.getByText('GORNJI', { exact: true }).first()).toBeVisible();
  await expect(plan.getByText('2600 mm', { exact: true })).toHaveCount(0);
  await expect(plan.getByText('SUDOPERA', { exact: true })).toHaveCount(0);
  await low.click();
  await expect(plan.getByText('2600 mm', { exact: true })).toBeVisible();
});

test('Ugaoni slepi gornji (user 2026-12-15: same rule as the lower blind corner): in the right corner the blind part goes right, door opens left, 388 from depth 320', async ({ page }) => {
  const p = example();
  p.elements = p.elements.filter((e: { id: string }) => e.id !== 'G3' && e.id !== 'G4');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/projekat', p);
  await page.getByPlaceholder(/Traži/).fill('ugaoni slepi');
  const plan = page.locator('svg[aria-label^="Tlocrt"]'), b = (await plan.boundingBox())!;
  const f = (await plan.locator('g', { has: page.locator('title', { hasText: /^F · / }) }).last().boundingBox())!;
  await page.getByRole('button', { name: /^Ugaoni slepi gornji/ }).dragTo(plan, { targetPosition: { x: f.x - b.x - 150, y: f.y - b.y + 10 } }); // on wall A, towards its right end (clamps into the A/C corner)
  await expect(plan.locator('title', { hasText: /^G3 · / })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Otvaranje: levo/ })).toBeVisible(); // door away from the corner, blind part right
  await go(page, '/element/G3');
  await expect(page.getByText('800 × 720 × 320 mm · gornji · zid A')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Slepi deo (gornji ugaoni)' })).toHaveValue('388');
  await expect(page.getByRole('row').filter({ hasText: 'Krilo' }).first()).toContainText('409');
  await expect(page.getByRole('row').filter({ hasText: 'Maska ugla' }).first()).toContainText('50');
});

test('Završni: Bočna maska gornja / Filer gornji (user 2026-12-15) hang at the wall units, no worktop; one front strip in the cut list', async ({ page }) => {
  const p = example();
  p.elements = p.elements.filter((e: { id: string }) => e.id !== 'G4'); // wall A 2800…3200 free at the wall-unit height
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/projekat', p);
  await page.getByPlaceholder(/Traži/).fill('maska');
  await expect(page.getByRole('button', { name: /^Bočna maska 19/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Filer gornji/ })).toHaveCount(0); // search hides it
  await page.getByPlaceholder(/Traži/).fill('gornj');
  await expect(page.getByRole('button', { name: /^Filer gornji/ })).toBeVisible();
  await page.getByPlaceholder(/Traži/).fill('maska');
  await page.locator('svg[aria-label^="Tlocrt"] title', { hasText: /^G3 · / }).locator('..').click(); // select G3: the card goes onto wall A
  await page.getByRole('button', { name: /^Bočna maska gornja/ }).click();
  await expect(page.locator('svg[aria-label^="Tlocrt"] title', { hasText: /^F1 · filer 19/ })).toHaveCount(1);
  await go(page, '/element/F1');
  await expect(page.getByRole('textbox', { name: 'Od poda (donja ivica)' })).toHaveValue('1450');
  await expect(page.getByRole('row').filter({ hasText: 'Filer' }).first()).toContainText('716');
  await expect(page.getByRole('row').filter({ hasText: 'Filer' }).first()).toContainText('15');
});
