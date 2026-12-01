// An offer that reached the customer shows on every screen (OfferNotice; user 2026-12-01: "kad stigne ponuda … svuda vidno,
// da možeš od svuda da otvoriš"). Needs the local API (apps/api on :3100) and MongoDB; skipped when it is not running.
import { expect, test } from '@playwright/test';
import { API, browserWith, workshopOwner } from './api';
import { example } from './util';

const call = (token: string, method: string, path: string, body?: unknown) =>
  fetch(API + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) }).then(r => r.json());

test.beforeAll(async () => {
  test.skip(!(await fetch(`${API}/health`).then(r => r.ok, () => false)), 'local API not running');
});

test('a new offer shows as a notice on every screen; Otvori ponudu opens Ponude; × hides it', async ({ browser }) => {
  const shop = await workshopOwner(), cust = await workshopOwner(); // any account can own a kitchen and send it
  const org = (await call(shop.accessToken, 'GET', '/organizations'))[0].id;
  await call(shop.accessToken, 'PUT', `/organizations/${org}/profile`, { name: 'Radionica Ponuda', city: 'Niš' });
  const k = await call(cust.accessToken, 'POST', '/me/projects', { name: 'Kuhinja za ponudu', data: example() });
  const [req] = await call(cust.accessToken, 'POST', '/me/requests', { projectId: k.id, workshops: [org] });
  await call(shop.accessToken, 'POST', `/requests/${req.id}/take`, {});

  const page = await browserWith(browser, cust, {}, '/projekti');
  const notice = page.getByRole('status', { name: 'Stigla ponuda' });
  await expect(notice).toHaveCount(0); // no offer yet
  await call(shop.accessToken, 'POST', `/requests/${req.id}/offers`, { total: 24500000 });
  await page.goto(`/krojna-lista?p=${k.id}`); // any screen
  await expect(notice).toContainText('Stigla ponuda v1', { timeout: 15_000 });
  await expect(notice).toContainText('Radionica Ponuda');
  await expect(notice).toContainText('245.000 RSD');
  await notice.getByRole('link', { name: 'Otvori ponudu' }).click();
  await expect(page).toHaveURL(/\/kupac\/ponude$/);
  await expect(notice).toHaveCount(0); // not on Ponude itself
  await page.goto('/projekti');
  await expect(notice).toBeVisible({ timeout: 15_000 }); // still waiting for an answer
  await notice.getByRole('button', { name: 'Sakrij obaveštenje' }).click();
  await expect(notice).toHaveCount(0);
});
