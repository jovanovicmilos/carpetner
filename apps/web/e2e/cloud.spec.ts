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
  // Preferences live in memory now (step 6): the header switch shows the account's choice; the old keys are gone.
  await expect(two.getByRole('switch', { name: 'Pomoć na ekranu' })).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => stored(one, 'kroj.help')).toBeNull();

  // Browser 3: its own different price list → the account's wins, no question (remote.ts).
  const three = await browserWith(browser, session, { 'kroj-prices': { state: { marginPct: 12 }, version: 0 } }, '/admin/katalog/pravila');
  await expect(three.getByLabel('Marža (%)')).toHaveValue('33', { timeout: 15_000 });
  await expect(three.getByRole('alertdialog')).toHaveCount(0);

  // Browser 2 turns help on; browser 4 then comes with old keys of its own: the account's value wins per key, an old key
  // the account does not have fills the gap, and the old keys leave the browser.
  await two.getByRole('switch', { name: 'Pomoć na ekranu' }).click();
  await expect.poll(() => fetch(`${API}/me/store/prefs`, auth).then(r => r.json()).then(r => r.data?.['kroj.help']), { timeout: 10_000 }).toBe('on');
  const four = await browserWith(browser, session, { 'kroj.tri': '3', 'kroj.help': 'off' }, '/admin/katalog/pravila');
  const prefs = () => fetch(`${API}/me/store/prefs`, auth).then(r => r.json()).then(r => [r.data?.['kroj.help'], r.data?.['kroj.tri'], r.data?.['kroj.elementSplit']]);
  await expect.poll(prefs, { timeout: 15_000 }).toEqual(['on', '3', '41']);
  await expect(four.getByRole('switch', { name: 'Pomoć na ekranu' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => four.evaluate(() => Object.keys(localStorage).filter(k => /^(kroj\.|kroj-posalji:|kroj-chat-dock)/.test(k)))).toEqual([]);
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
  await expect(page).toHaveURL(/\/ponuda\?p=\w+$/); // the address names the project now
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

test('the session is a cookie the page cannot read: it survives a reload, nothing of it in storage; Odjava ends it', async ({ browser }) => {
  const session = await workshopOwner();
  const page = await browserWith(browser, session, {}, '/projekti');
  const menu = page.getByRole('button', { name: 'Radionica' });
  await expect(menu).toBeVisible({ timeout: 15_000 });
  const visible = () => page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie);
  expect(await visible()).not.toMatch(/eyJ/); // no token (JWT) where scripts could read it
  await page.reload();
  await expect(menu).toBeVisible({ timeout: 15_000 });
  await menu.click();
  await page.getByRole('menuitem', { name: 'Odjava' }).click();
  await expect(page).toHaveURL(/\/prijava$/);
  await expect.poll(async () => (await page.context().cookies()).some(c => c.name === 'kroj_refresh')).toBe(false);
  expect(await page.evaluate(() => fetch('/api/v1/auth/token', { method: 'POST' }).then(r => r.status))).toBe(401);
});

test('guard (migration step 11): after a session of use nothing of ours stays in localStorage, sessionStorage or IndexedDB', async ({ browser }) => {
  const session = await workshopOwner();
  // An old browser: its copies are taken in, sent and removed (kroj-cloud / kroj-plan were the last ones the app wrote).
  const page = await browserWith(browser, session, {
    'kroj-project': { state: { project: example() }, version: 0 },
    'kroj-cloud': { state: { owner: 'x|y', keys: [] }, version: 0 },
    'kroj-plan': { state: { grants: [{ product: 'start', from: '2026-11-01' }] }, version: 0 },
    'kroj.help': 'off',
  }, '/projekat');
  await page.getByRole('tab', { name: 'Tehnički', exact: true }).click({ timeout: 15_000 }); // a preference
  await page.getByRole('button', { name: 'Kote i prolazi' }).click();
  for (const path of ['/3d', '/krojna-lista', '/ponuda', '/admin/katalog/ploce', '/projekti']) {
    await page.getByRole('link').first().waitFor();
    await page.evaluate(p => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path); // in-app navigation: memory stays
  }
  const ours = () => page.evaluate(async () => [
    ...Object.keys(localStorage), ...Object.keys(sessionStorage).map(k => `session:${k}`),
    ...(await indexedDB.databases()).map(d => `idb:${d.name}`),
  ].filter(k => /kroj/i.test(k)));
  await expect.poll(ours, { timeout: 15_000 }).toEqual([]);
});

test('project screens carry the project id (?p=): a reload or a copied link opens that project, not the last one opened elsewhere', async ({ browser }) => {
  const session = await workshopOwner();
  const auth = { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' };
  const org = (await fetch(`${API}/organizations`, { headers: auth }).then(r => r.json()))[0].id;
  const post = (name: string) => { const data = { ...example(), id: `p-${name}`, name }; return fetch(`${API}/organizations/${org}/projects`, { method: 'POST', headers: auth, body: JSON.stringify({ data, name, customer: '' }) }).then(r => r.json()) as Promise<{ id: string }>; };
  const a = await post('Kuhinja Prva'), b = await post('Kuhinja Druga');

  const page = await browserWith(browser, session, {}, `/projekat?p=${a.id}`);
  await expect(page.getByText('Kuhinja Prva').first()).toBeVisible({ timeout: 15_000 });
  // Another tab opens B (the account's "last opened" is B now); this tab's reload still shows A.
  const other = await page.context().newPage();
  await other.goto(`/nacrti?p=${b.id}`);
  await expect(other.getByText('Kuhinja Druga').first()).toBeVisible({ timeout: 15_000 });
  await expect(other).toHaveURL(new RegExp(`/nacrti\\?p=${b.id}$`));
  await page.reload();
  await expect(page.getByText('Kuhinja Prva').first()).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(new RegExp(`/projekat\\?p=${a.id}$`));
  // In-app links keep the id on the address.
  await page.getByRole('link', { name: /3D/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`/3d\\?p=${a.id}$`));
});

test('the avatar in the workshop header opens the account menu (the site\'s): name, e-mail, pages, Odjava', async ({ browser }) => {
  const session = await workshopOwner();
  const page = await browserWith(browser, session, {}, '/projekti');
  await page.getByRole('button', { name: /^Nalog: / }).click();
  const menu = page.getByRole('menu', { name: 'Nalog' });
  await expect(menu).toContainText(session.user.email);
  await expect(menu.getByRole('menuitem', { name: 'Profil radionice' })).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Odjava' }).click();
  await expect(page).toHaveURL(/\/prijava/);
});
