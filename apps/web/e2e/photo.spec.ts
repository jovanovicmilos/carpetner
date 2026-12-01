// "Slika za ponudu" → Visoko = path-traced render (SceneGL renderPhoto, docs/3D.md phase 5). Guards what the tracer reads
// differently from the raster view: a pure white background, the walls' vertex colours and the worktop's clear coat all
// traced black before they were adjusted (2026-12-01). Small and few samples: checks colours, not quality.
import { expect, test } from '@playwright/test';
import { example, open } from './util';

test('the path-traced photo has a light background, light walls and a wooden worktop (nothing traced black)', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, '/3d', { ...example(), look: { worktop: 'Hrast' } });
  await expect(page.getByRole('button', { name: 'Slika za ponudu' })).toBeVisible();
  const px = await page.evaluate(async () => {
    const g = await import('/src/SceneGL.tsx'), l = await import('/src/look.ts'), st = await import('/src/store.ts');
    const p = st.useProject.getState().project!;
    const png = await g.renderPhoto(p, l.realPalette(p), 480, 300, 'iso', 24, undefined, 60_000);
    const img = new Image(); img.src = png; await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 480, height: 300 }), x = c.getContext('2d')!;
    x.drawImage(img, 0, 0);
    // averages over a few pixels: background (top-left corner), back wall A (above the window side), worktop on wall A
    const avg = (cx: number, cy: number) => { const d = x.getImageData(cx - 3, cy - 3, 7, 7).data; const s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k]; return s.map(v => Math.round(v / (d.length / 4))); };
    return { bg: avg(10, 10), wall: avg(150, 60), top: avg(350, 165) };
  });
  const lum = (c: number[]) => (c[0] + c[1] + c[2]) / 3;
  expect(lum(px.bg)).toBeGreaterThan(200);
  expect(lum(px.wall)).toBeGreaterThan(120);
  expect(lum(px.top)).toBeGreaterThan(40); // oak, not black
  expect(px.top[0]).toBeGreaterThan(px.top[2]); // warm wood
});
