// The live 3D view draws only when something changes (SceneGL frameloop "demand", user 2026-12-01: "3D da bude normalan" —
// it used to draw 60 frames a second with shadows and AO while nothing moved). A still view makes no WebGL draw calls.
import { expect, test } from '@playwright/test';
import { open } from './util';

const drawsIn = (page: import('@playwright/test').Page, ms: number) => page.evaluate(ms => new Promise<number>(res => {
  const c = document.querySelector('main canvas') as HTMLCanvasElement | null;
  const gl = c?.getContext('webgl2') as (WebGL2RenderingContext & { drawElements: (...a: unknown[]) => void }) | null;
  if (!gl) return res(-1);
  let n = 0; const o = gl.drawElements.bind(gl);
  gl.drawElements = (...a: unknown[]) => { n++; return o(...(a as Parameters<WebGL2RenderingContext['drawElements']>)); };
  setTimeout(() => { gl.drawElements = o; res(n); }, ms);
}), ms);

test('Realni 3D: once loaded, a still view draws nothing; orbiting draws again', async ({ page }) => {
  await open(page, '/3d');
  await expect(page.locator('main canvas')).toBeVisible();
  await expect.poll(() => drawsIn(page, 1000), { timeout: 20_000 }).toBe(0); // settles after the HDRI and textures arrive
  const box = (await page.locator('main canvas').boundingBox())!;
  const drawing = drawsIn(page, 1000);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  for (let i = 0; i < 10; i++) await page.mouse.move(box.x + box.width / 2 + i * 15, box.y + box.height / 2, { steps: 2 });
  await page.mouse.up();
  expect(await drawing).toBeGreaterThan(0);
});

test('Otvori animates the first time too (after the scene sat idle, the first frame used to jump to the end)', async ({ page }) => {
  await open(page, '/3d');
  await page.getByRole('radio', { name: 'Realni prikaz' }).click().catch(() => {});
  await expect(page.getByRole('button', { name: 'Rasklopi' })).toHaveCount(0); // whole kitchen: no Rasklopi (user 2026-12-03)
  await page.waitForTimeout(2500); // idle: frameloop "demand" draws nothing
  await page.getByRole('button', { name: 'Otvori krila i fioke' }).click();
  await page.waitForTimeout(150);
  const mid = await page.locator('canvas').first().screenshot();
  await page.waitForTimeout(1200);
  const end = await page.locator('canvas').first().screenshot();
  expect(mid.equals(end)).toBe(false); // still moving 150 ms in (the animation takes 0.7 s)
});
