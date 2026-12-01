// Messages of a kitchen shared with a customer: the chat dock on the project screens loads the thread itself
// (user 2026-12-01 "Poruke ne rade, ne prikazuje se ništa": only Saradnja polled it after the presence chip left the
// project bar). Needs the local API (apps/api on :3100) and MongoDB; skipped when it is not running.
import { expect, test } from '@playwright/test';
import { API, browserWith, workshopOwner } from './api';
import { example } from './util';

const call = (token: string, method: string, path: string, body?: unknown) =>
  fetch(API + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) }).then(r => r.json());

test.beforeAll(async () => {
  test.skip(!(await fetch(`${API}/health`).then(r => r.ok, () => false)), 'local API not running');
});

test('a message from the customer shows in the workshop\'s chat dock in Prostor and on the other project screens', async ({ browser }) => {
  const shop = await workshopOwner(), cust = await workshopOwner(); // any account can own a kitchen and send it
  const org = (await call(shop.accessToken, 'GET', '/organizations'))[0].id;
  await call(shop.accessToken, 'PUT', `/organizations/${org}/profile`, { city: 'Novi Sad' }); // listed → can get requests
  const k = await call(cust.accessToken, 'POST', '/me/projects', { name: 'Kuhinja za poruke', data: example() });
  const [req] = await call(cust.accessToken, 'POST', '/me/requests', { projectId: k.id, workshops: [org] });
  await call(shop.accessToken, 'POST', `/requests/${req.id}/take`, {});
  await call(cust.accessToken, 'POST', `/requests/${req.id}/messages`, { text: 'Dobar dan, kada možete da izmerite?' });

  const page = await browserWith(browser, shop, {}, `/projekat?p=${k.id}`);
  const dock = page.getByRole('region', { name: /^Poruke sa: / });
  await expect(dock).toContainText('Dobar dan, kada možete da izmerite?', { timeout: 15_000 }); // collapsed: the last message as the preview
  // Shared session: the Izabrano sidebar only while something is selected (user 2026-12-01: no empty sidebar).
  await expect(page.getByRole('complementary', { name: 'Izabrano' })).toBeHidden();
  await page.getByRole('tab', { name: 'Tehnički', exact: true }).click(); // its unit labels are the click targets
  const b = (await page.locator('svg text', { hasText: /^D2/ }).first().boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height + 20);
  await expect(page.getByRole('complementary', { name: 'Izabrano' })).toBeVisible();
  await page.getByRole('button', { name: /^Otvori poruke/ }).click();
  await expect(dock.getByRole('list', { name: 'Poruke i izmene' })).toContainText('Dobar dan, kada možete da izmerite?');
  // A reload of Prostor draws it once the project is back from the account (it used to go blank: hook order).
  await page.reload();
  await expect(page.getByRole('img', { name: /^Tlocrt: / })).toBeVisible({ timeout: 15_000 });
  await page.goto(`/krojna-lista?p=${k.id}`); // another project screen: the dock of AppShell (ProjectChat)
  await expect(page.getByRole('region', { name: /^Poruke sa: / })).toContainText('Dobar dan', { timeout: 15_000 });
});
