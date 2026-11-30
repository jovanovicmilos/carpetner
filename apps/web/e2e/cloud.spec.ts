// Everything of a signed-in user is on the server (remote.ts): data made in browser 1 is there in a fresh browser 2;
// a browser with its own different data takes the account's; parallel changes of one key merge. Needs the local API (apps/api on :3100 via the Vite proxy) and MongoDB;
// skipped when the API is not running. Accounts are made fresh (the e-mail link token is signed with apps/api/.env SECRET).
import { expect, test, type Page } from '@playwright/test';
import { API, browserWith, workshopOwner } from './api';
import { example } from './util';

const stored = (page: Page, key: string) => page.evaluate(k => { const v = localStorage.getItem(k); try { return JSON.parse(v!); } catch { return v; } }, key);

test.beforeAll(async () => {
  test.skip(!(await fetch(`${API}/health`).then(r => r.ok, () => false)), 'local API not running');
});

test('data made in browser 1 is there in a fresh browser 2; the account wins over other local data; parallel changes merge', async ({ browser }) => {
  const session = await workshopOwner();
  const project = example();
  const underlay = { src: 'data:image/png;base64,iVBORw0KGgo=', x: 10, y: 20, w: 5000, h: 3000, opacity: 0.5 };
  const template = { key: 'tpl-cloud', name: 'Moj šablon (cloud)', element: { kind: 'base', width: 600, height: 720, depth: 560, legs: 100, shelves: 1, doors: 1, hinge: 'L' } };

  // Browser 1: made before signing in on this computer → sent to the account.
  const one = await browserWith(browser, session, {
    'kroj-project': { state: { project }, version: 0 },
    'kroj-prices': { state: { marginPct: 33 }, version: 0 },
    'kroj-templates': { state: { list: [template] }, version: 0 },
    'kroj-underlay': { state: { byProject: { [project.id]: underlay } }, version: 1 },
    'kroj.help': 'off',
    'kroj.elementSplit': '41',
  });
  const auth = { headers: { Authorization: `Bearer ${session.accessToken}` } };
  const org = (await fetch(`${API}/organizations`, auth).then(r => r.json()))[0].id; // from the API: the page may not have loaded it yet
  await expect.poll(async () => (await fetch(`${API}/organizations/${org}/store`, auth).then(r => r.json())).map((x: { key: string }) => x.key).sort(), { timeout: 15_000 })
    .toEqual(expect.arrayContaining(['prices', 'templates', `underlay:${project.id}`]));
  await expect.poll(() => fetch(`${API}/me/store/prefs`, { headers: { Authorization: `Bearer ${session.accessToken}` } }).then(r => r.json()).then(r => r.data?.['kroj.help']), { timeout: 10_000 }).toBe('off');

  // The old browser copies of the settings (before step 3) are gone once they are on the account.
  await expect.poll(() => stored(one, 'kroj-prices'), { timeout: 10_000 }).toBeNull();
  await expect.poll(() => stored(one, 'kroj-templates')).toBeNull();

  // Browser 2: nothing local → everything comes from the account (settings live in memory: checked on the screen).
  const two = await browserWith(browser, session, {}, '/admin/katalog/pravila');
  await expect(two.getByLabel('Marža (%)')).toHaveValue('33', { timeout: 15_000 });
  // The underlay image is a file on the server; the store document only names it (step 5).
  const ul = await fetch(`${API}/organizations/${org}/store/${encodeURIComponent(`underlay:${project.id}`)}`, auth).then(r => r.json());
  expect(ul.data).toMatchObject({ x: 10, y: 20, w: 5000, src: expect.stringMatching(/^file:[0-9a-f]{24}$/) });
  const img = await fetch(`${API}/files/${ul.data.src.slice(5)}`, auth);
  expect(img.headers.get('content-type')).toBe('image/png');
  expect(Buffer.from(await img.arrayBuffer()).toString('base64')).toBe(underlay.src.split(',')[1]);
  expect(await stored(one, 'kroj-underlay')).toBeNull(); // the old browser copy went with the save
  await expect.poll(() => stored(two, 'kroj.help')).toBe('off');
  await expect.poll(() => stored(two, 'kroj.elementSplit')).toBe(41);

  // Browser 3: its own different price list → the account's wins, no question (remote.ts).
  const three = await browserWith(browser, session, { 'kroj-prices': { state: { marginPct: 12 }, version: 0 } }, '/admin/katalog/pravila');
  await expect(three.getByLabel('Marža (%)')).toHaveValue('33', { timeout: 15_000 });
  await expect(three.getByRole('alertdialog')).toHaveCount(0);

  // Two browsers change preferences at the same time: the later one gets 409, merges, and both changes stay.
  await two.evaluate(() => localStorage.setItem('kroj.dva', '2'));
  await three.evaluate(() => localStorage.setItem('kroj.tri', '3'));
  await expect.poll(() => fetch(`${API}/me/store/prefs`, { headers: { Authorization: `Bearer ${session.accessToken}` } }).then(r => r.json()).then(r => [r.data?.['kroj.dva'], r.data?.['kroj.tri']]), { timeout: 15_000 }).toEqual(['2', '3']);

  // A later change in browser 2 goes to the account too.
  await two.evaluate(() => localStorage.setItem('kroj.help', 'on'));
  await expect.poll(() => fetch(`${API}/me/store/prefs`, { headers: { Authorization: `Bearer ${session.accessToken}` } }).then(r => r.json()).then(r => r.data?.['kroj.help']), { timeout: 10_000 }).toBe('on');
});

test('projects live on the account: an old browser copy is sent and removed, the open project comes back after a reload', async ({ browser }) => {
  const session = await workshopOwner();
  const project = { ...example(), name: 'Kuhinja na nalogu' };
  const page = await browserWith(browser, session, { 'kroj-project': { state: { project }, version: 0 } }, '/projekti');
  const auth = { headers: { Authorization: `Bearer ${session.accessToken}` } };
  const org = (await fetch(`${API}/organizations`, auth).then(r => r.json()))[0].id;
  await expect.poll(async () => (await fetch(`${API}/organizations/${org}/projects`, auth).then(r => r.json())).map((p: { name: string }) => p.name), { timeout: 15_000 }).toContain('Kuhinja na nalogu');
  await expect.poll(() => stored(page, 'kroj-project'), { timeout: 10_000 }).toBeNull();
  expect(await stored(page, 'kroj-projects')).toBeNull();
  await page.goto('/ponuda'); // a reload: nothing of the project in the browser, it comes from the account
  await expect(page.getByText('Kuhinja na nalogu').first()).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/ponuda$/);
});

test('signed out, a project is this tab only: a reload starts again', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(p => localStorage.setItem('kroj-project', JSON.stringify({ state: { project: p }, version: 0 })), { ...example(), name: 'Proba bez naloga' });
  await page.goto('/projekat');
  await expect(page.getByText('Proba bez naloga').first()).toBeVisible();
  await page.evaluate(() => localStorage.removeItem('kroj-project')); // the copy a test (or an old browser) left: the app never writes it
  await page.goto('/ponuda');
  await expect(page).toHaveURL(/\/brzi-start$/);
});
