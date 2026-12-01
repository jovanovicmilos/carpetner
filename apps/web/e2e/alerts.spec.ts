// Warnings read as one sentence: shadcn's AlertDescription is a grid, so a link inside bare text got its own row
// (user 2026-12-01: "tekst pa break pa link Katalog i cene pa break pa tačka"). Text with inline elements is wrapped in <p>.
import { expect, test } from '@playwright/test';
import { example, open } from './util';

test('Ponuda: the "Nema cene" warning is one line with the Katalog i cene link inside it', async ({ page }) => {
  const raw = example();
  const p = { ...raw, materials: { ...raw.materials, 'iv18-u702': { id: 'iv18-u702', name: 'Iverica 18 kašmir U702', thickness: 18, kind: 'chipboard', sheet: { l: 2800, w: 2070 }, grain: false } },
    elements: raw.elements.map((e: { materials: object }) => ({ ...e, materials: { ...e.materials, front: 'iv18-u702' } })) };
  await open(page, '/ponuda', p);
  const alert = page.getByRole('alert').filter({ hasText: 'Nema cene u cenovniku za: Iverica 18 kašmir U702' });
  await expect(alert).toContainText('Dodaj cenu u Katalog i cene.');
  const a = (await alert.boundingBox())!, link = (await alert.getByRole('link', { name: 'Katalog i cene' }).boundingBox())!;
  expect(a.height).toBeLessThan(60); // one row, not three
  expect(Math.abs(link.y + link.height / 2 - (a.y + a.height / 2))).toBeLessThan(6);
});
