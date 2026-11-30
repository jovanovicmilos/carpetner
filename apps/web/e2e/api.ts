// Helpers for e2e tests against the local API (apps/api on :3100, MongoDB): fresh signed-in accounts and browsers.
import type { Browser } from '@playwright/test';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const API = 'http://localhost:3100/api/v1';
const secret = () => readFileSync(new URL('../../api/.env', import.meta.url), 'utf8').match(/^SECRET=(.*)$/m)?.[1]?.trim() ?? '';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(id: string, purpose: string) {
  const now = Math.floor(Date.now() / 1000), body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ _id: id, purpose, iat: now, exp: now + 600, jti: randomUUID() })}`;
  return `${body}.${createHmac('sha256', secret()).update(body).digest('base64url')}`;
}
export const post = async (path: string, body: unknown) => (await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();

/** A new workshop owner, signed in (the session as the app stores it). */
export async function workshopOwner() {
  const mail = `cloud-${Date.now()}-${Math.round(Math.random() * 1e6)}@kroj.test`;
  const { user } = await post('/auth/register', { email: mail, password: 'lozinka123', workshop: 'Cloud test' });
  return post('/auth/verify', { token: jwt(user._id, 'verify') });
}

/** A fresh browser with this session and the given local data, at `path`. */
export async function browserWith(browser: Browser, session: unknown, local: Record<string, unknown>, path = '/projekti') {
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
export const apiUp = () => fetch(`${API}/health`).then(r => r.ok, () => false);
