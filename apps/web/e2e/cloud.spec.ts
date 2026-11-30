// Everything of a signed-in user is on the server (cloud.tsx): data made in browser 1 is there in a fresh browser 2;
// a browser with its own different data asks once. Needs the local API (apps/api on :3100 via the Vite proxy) and MongoDB;
// skipped when the API is not running. Accounts are made fresh (the e-mail link token is signed with apps/api/.env SECRET).
import { expect, test, type Browser, type Page } from '@playwright/test';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { example } from './util';

const API = 'http://localhost:3100/api/v1';
const secret = () => readFileSync(new URL('../../api/.env', import.meta.url), 'utf8').match(/^SECRET=(.*)$/m)?.[1]?.trim() ?? '';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(id: string, purpose: string) {
  const now = Math.floor(Date.now() / 1000), body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ _id: id, purpose, iat: now, exp: now + 600, jti: randomUUID() })}`;
  return `${body}.${createHmac('sha256', secret()).update(body).digest('base64url')}`;
}
const post = async (path: string, body: unknown) => (await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();

/** A new workshop owner, signed in (the session as the app stores it). */
async function workshopOwner() {
  const mail = `cloud-${Date.now()}-${Math.round(Math.random() * 1e6)}@kroj.test`;
  const { user } = await post('/auth/register', { email: mail, password: 'lozinka123', workshop: 'Cloud test' });
  return post('/auth/verify', { token: jwt(user._id, 'verify') });
}

/** A fresh browser with this session and the given local data, at `path`. */
async function browserWith(browser: Browser, session: unknown, local: Record<string, unknown>, path = '/projekti') {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await page.evaluate(([s, l]) => {
    localStorage.clear();
    localStorage.setItem('kroj-session', JSON.stringify({ state: { session: s, workshops: [] }, version: 0 }));
    for (const [k, v] of Object.entries(l as Record<string, unknown>)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  }, [session, local] as const);
  await page.goto(path);
  return page;
}
const stored = (page: Page, key: string) => page.evaluate(k => { const v = localStorage.getItem(k); try { return JSON.parse(v!); } catch { return v; } }, key);

test.beforeAll(async () => {
  test.skip(!(await fetch(`${API}/health`).then(r => r.ok, () => false)), 'local API not running');
});

test('data made in browser 1 is there in a fresh browser 2; different data asks once', async ({ browser }) => {
  const session = await workshopOwner();
  const project = example();
  const underlay = { src: 'data:image/png;base64,iVBORw0KGgo=', x: 10, y: 20, w: 5000, h: 3000, opacity: 0.5 };
  const template = { key: 'tpl-cloud', name: 'Moj šablon (cloud)', element: { kind: 'base', width: 600, height: 720, depth: 560, legs: 100, shelves: 1, doors: 1, hinge: 'L' } };

  // Browser 1: made before signing in on this computer → sent to the account.
  await browserWith(browser, session, {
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

  // Browser 2: nothing local → everything comes from the account.
  const two = await browserWith(browser, session, {});
  await expect.poll(async () => (await stored(two, 'kroj-prices'))?.state?.marginPct, { timeout: 15_000 }).toBe(33);
  // keys arrive one after another: wait for each
  await expect.poll(async () => (await stored(two, 'kroj-templates'))?.state?.list?.map((t: { name: string }) => t.name) ?? []).toContain('Moj šablon (cloud)');
  await expect.poll(async () => (await stored(two, 'kroj-underlay'))?.state?.byProject?.[project.id]).toMatchObject({ x: 10, y: 20, w: 5000 });
  await expect.poll(() => stored(two, 'kroj.help')).toBe('off');
  await expect.poll(() => stored(two, 'kroj.elementSplit')).toBe(41);

  // Browser 3: its own different price list → asked; "Zadrži sa naloga" takes the account's.
  const three = await browserWith(browser, session, { 'kroj-prices': { state: { marginPct: 12 }, version: 0 } });
  await expect(three.getByRole('alertdialog')).toContainText('cenovnik');
  await three.getByRole('button', { name: 'Zadrži sa naloga' }).click();
  await expect.poll(async () => (await stored(three, 'kroj-prices'))?.state?.marginPct).toBe(33);

  // A later change in browser 2 goes to the account too.
  await two.evaluate(() => localStorage.setItem('kroj.help', 'on'));
  await expect.poll(() => fetch(`${API}/me/store/prefs`, { headers: { Authorization: `Bearer ${session.accessToken}` } }).then(r => r.json()).then(r => r.data?.['kroj.help']), { timeout: 10_000 }).toBe('on');
});
