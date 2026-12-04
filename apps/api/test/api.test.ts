// End to end against an in-memory MongoDB: accounts, workshops with the trial plan, and workshop isolation of projects.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { autoMap, parseCsv, rowsToRecords, type ImportSection } from 'engine';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { outbox } from '../src/mail';

let mongo: MongoMemoryServer, server: Server, base = '';
// A locally installed mongod is used when there is one (no download); otherwise mongodb-memory-server fetches it.
const systemBinary = (() => { try { return execSync('command -v mongod', { encoding: 'utf8' }).trim() || undefined; } catch { return undefined; } })();

beforeAll(async () => {
  process.env.SECRET = 'test-secret';
  process.env.FRONTEND_BASE_URL = 'http://front.test';
  mongo = await MongoMemoryServer.create({ binary: { systemBinary } });
  await mongoose.connect(mongo.getUri());
  server = createApp({ rateLimit: false }).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
}, 60_000);
afterAll(async () => { server?.close(); await mongoose.disconnect(); await mongo?.stop(); });

/** `refresh` = the refresh cookie to send; the result's `refresh` / `setCookie` = what the API set. */
async function call(method: string, path: string, body?: unknown, token?: string, refresh?: string) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...(refresh && { Cookie: `kroj_refresh=${refresh}` }) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text(), setCookie = res.headers.get('set-cookie') ?? '';
  return { status: res.status, body: text ? JSON.parse(text) : null, setCookie, refresh: setCookie.match(/kroj_refresh=([^;]*)/)?.[1] ?? '' };
}
const tokenFrom = (mail: string, param: string) => new URL(outbox.findLast(m => m.to === mail)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get(param)!;

/** Registers, confirms the e-mail and returns the session. */
async function signUp(mail: string) {
  expect((await call('POST', '/auth/register', { name: 'Test', email: mail, password: 'lozinka123' })).status).toBe(201);
  const v = await call('POST', '/auth/verify', { token: tokenFrom(mail, 'potvrda') });
  expect(v.status).toBe(200);
  return { ...v.body, refreshToken: v.refresh } as { accessToken: string; refreshToken: string; user: { email: string; hasPassword: boolean } };
}

describe('accounts', () => {
  it('register → no login before confirmation → confirm → login; secrets never leave the API', async () => {
    const r = await call('POST', '/auth/register', { name: 'Ana', email: 'Ana@Radionica.rs', password: 'lozinka123' });
    expect(r.status).toBe(201);
    expect(r.body.user).not.toHaveProperty('password');
    expect((await call('POST', '/auth/register', { name: 'Ana', email: 'ana@radionica.rs', password: 'lozinka123' })).body).toEqual({ error: 'email_taken' });
    expect((await call('POST', '/auth/login', { email: 'ana@radionica.rs', password: 'lozinka123' })).body).toEqual({ error: 'not_verified' });
    const token = tokenFrom('ana@radionica.rs', 'potvrda');
    const v = await call('POST', '/auth/verify', { token });
    expect(v.body.user).toMatchObject({ email: 'ana@radionica.rs', verified: true, hasPassword: true });
    expect(v.body.user).not.toHaveProperty('accessTokens');
    expect((await call('POST', '/auth/verify', { token })).status).toBe(409); // the link signs in once
    expect((await call('POST', '/auth/login', { email: 'ana@radionica.rs', password: 'pogresna1' })).body).toEqual({ error: 'wrong_login' });
    const l = await call('POST', '/auth/login', { email: 'ana@radionica.rs', password: 'lozinka123' });
    expect((await call('GET', '/auth/me', undefined, l.body.accessToken)).body.user.email).toBe('ana@radionica.rs');
  });

  it('a short password or a bad address is refused', async () => {
    expect((await call('POST', '/auth/register', { name: 'X', email: 'x@y.rs', password: 'kratka' })).body).toEqual({ error: 'weak_password' });
    expect((await call('POST', '/auth/register', { name: 'X', email: 'nije-adresa', password: 'lozinka123' })).body).toEqual({ error: 'invalid_email' });
  });

  it('refresh rotates, logout ends the session, tokens of one purpose are not accepted for another', async () => {
    const s = await signUp('bojan@radionica.rs');
    // The refresh token is only a cookie: httpOnly, SameSite=Strict, sent to /auth only; never in a body.
    expect(s.refreshToken).toBeTruthy();
    expect(JSON.stringify(s).match(/refreshToken/g)?.length).toBe(1); // only the one added above
    expect((await call('POST', '/auth/token', {})).status).toBe(401); // no cookie
    const t = await call('POST', '/auth/token', {}, undefined, s.refreshToken);
    expect(t.status).toBe(200);
    expect(t.body).toMatchObject({ accessToken: expect.any(String), user: { email: 'bojan@radionica.rs' } });
    expect(t.body).not.toHaveProperty('refreshToken');
    expect(t.setCookie).toMatch(/HttpOnly/); expect(t.setCookie).toMatch(/SameSite=Strict/); expect(t.setCookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(t.refresh).not.toBe(s.refreshToken);
    const old = await call('POST', '/auth/token', {}, undefined, s.refreshToken);
    expect(old.status).toBe(401); // used once
    expect(old.setCookie).toBe(''); // the cookie stays: another tab may hold the rotated one
    expect((await call('GET', '/auth/me', undefined, s.refreshToken)).status).toBe(401); // refresh is not an access token
    const out = await call('POST', '/auth/logout', {}, t.body.accessToken, t.refresh);
    expect(out.status).toBe(204);
    expect(out.setCookie).toMatch(/kroj_refresh=;/); // cleared
    expect((await call('GET', '/auth/me', undefined, t.body.accessToken)).status).toBe(401);
    expect((await call('POST', '/auth/token', {}, undefined, t.refresh)).status).toBe(401); // the refresh token went too
  });

  it('password reset by e-mail: works once, signs out every device', async () => {
    const s = await signUp('ceca@radionica.rs');
    expect((await call('POST', '/auth/password/reset', { email: 'nema@nikog.rs' })).status).toBe(204); // does not reveal accounts
    expect((await call('POST', '/auth/password/reset', { email: 'ceca@radionica.rs' })).status).toBe(204);
    const token = tokenFrom('ceca@radionica.rs', 'lozinka');
    expect((await call('POST', '/auth/password/reset/confirm', { token, password: 'nova-lozinka' })).status).toBe(204);
    expect((await call('POST', '/auth/password/reset/confirm', { token, password: 'treca-lozinka' })).status).toBe(401);
    expect((await call('GET', '/auth/me', undefined, s.accessToken)).status).toBe(401);
    expect((await call('POST', '/auth/login', { email: 'ceca@radionica.rs', password: 'nova-lozinka' })).status).toBe(200);
  });
});

describe('sign-up as a workshop (Prijava → Nova radionica)', () => {
  it('the workshop typed at sign-up is made when the e-mail is confirmed, the person name is optional', async () => {
    expect((await call('POST', '/auth/register', { email: 'stolar@drvo.rs', password: 'lozinka123', workshop: 'Stolarija Drvo' })).status).toBe(201);
    const v = await call('POST', '/auth/verify', { token: tokenFrom('stolar@drvo.rs', 'potvrda') });
    expect(v.body.user).toMatchObject({ name: 'stolar' });
    expect(v.body.user).not.toHaveProperty('pendingWorkshop');
    const orgs = await call('GET', '/organizations', undefined, v.body.accessToken);
    expect(orgs.body).toMatchObject([{ name: 'Stolarija Drvo', role: 'owner' }]);
    expect(orgs.body[0].features).toContain('cutlist');
  });
});

describe('rate limits', () => {
  it('failed logins from one address stop at 10 per 15 minutes', async () => {
    const s = createApp().listen(0);
    const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}/api/v1/auth/login`;
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a@b.rs', password: 'x' }) })).status);
    s.close();
    expect(codes).toEqual([...Array(10).fill(401), 429]);
  });
});

describe('workshops and projects', () => {
  it('a new workshop gets Start + 30 days of Pro; projects are visible only to its members', async () => {
    const a = await signUp('vlasnik.a@radionica.rs');
    const b = await signUp('vlasnik.b@radionica.rs');
    const orgA = await call('POST', '/organizations', { name: 'Radionica A' }, a.accessToken);
    expect(orgA.status).toBe(201);
    expect(orgA.body).toMatchObject({ name: 'Radionica A', role: 'owner' });
    expect(orgA.body.features).toContain('cutlist');
    expect(orgA.body.grants.find((g: { product: string }) => g.product === 'pro')).toMatchObject({ trial: true });
    const orgB = await call('POST', '/organizations', { name: 'Radionica B' }, b.accessToken);

    const data = { id: 'p1', name: 'Kuhinja Petrović', elements: [] };
    const p = await call('POST', `/organizations/${orgA.body.id}/projects`, { name: 'Kuhinja Petrović', data }, a.accessToken);
    expect(p.status).toBe(201);
    expect((await call('GET', `/projects/${p.body.id}`, undefined, a.accessToken)).body.data).toEqual(data);
    expect((await call('GET', `/organizations/${orgA.body.id}/projects`, undefined, a.accessToken)).body[0]).toMatchObject({ clientId: 'p1', name: 'Kuhinja Petrović' });
    expect((await call('PUT', `/projects/${p.body.id}`, { data: { ...data, elements: [{ id: 'D1' }] } }, a.accessToken)).status).toBe(200);
    expect((await call('GET', `/projects/${p.body.id}`, undefined, a.accessToken)).body.data.elements).toEqual([{ id: 'D1' }]);
    // a project name may not be blank (design ProjekatNaziv)
    expect((await call('PUT', `/projects/${p.body.id}`, { name: '   ' }, a.accessToken)).body).toEqual({ error: 'empty_name' });
    expect((await call('POST', `/organizations/${orgA.body.id}/projects`, { name: '', data }, a.accessToken)).status).toBe(400);

    // Workshop B sees nothing of A: same answer as for a project that does not exist.
    for (const [m, path, body] of [['GET', `/projects/${p.body.id}`], ['PUT', `/projects/${p.body.id}`, { name: 'x' }], ['DELETE', `/projects/${p.body.id}`],
      ['GET', `/organizations/${orgA.body.id}/projects`], ['POST', `/organizations/${orgA.body.id}/projects`, { data }]] as const) {
      expect((await call(m, path, body, b.accessToken)).body, `${m} ${path}`).toEqual({ error: 'not_found' });
    }
    expect((await call('GET', `/organizations/${orgB.body.id}/projects`, undefined, b.accessToken)).body).toEqual([]);
    expect((await call('GET', '/organizations', undefined, b.accessToken)).body.map((o: { name: string }) => o.name)).toEqual(['Radionica B']);
    expect((await call('GET', '/projects/not-an-id', undefined, a.accessToken)).status).toBe(404);
    expect((await call('GET', `/organizations/${orgA.body.id}/projects`)).status).toBe(401);

    expect((await call('DELETE', `/projects/${p.body.id}`, undefined, a.accessToken)).body).toEqual({ error: 'wrong_password' });
    expect((await call('DELETE', `/projects/${p.body.id}`, { password: 'pogresna1' }, a.accessToken)).body).toEqual({ error: 'wrong_password' });
    expect((await call('DELETE', `/projects/${p.body.id}`, { password: 'lozinka123' }, a.accessToken)).status).toBe(204);
    expect((await call('GET', `/organizations/${orgA.body.id}/projects`, undefined, a.accessToken)).body).toEqual([]);
  });
});

describe('Link za kupca (read-only share link)', () => {
  it('the owner makes a link; anyone opens it without an account; a stranger cannot; removing it ends it', async () => {
    const a = await signUp('vlasnik.link@radionica.rs');
    const x = await signUp('strani.link@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Radionica Link' }, a.accessToken)).body.id as string;
    const data = { id: 'p-link', name: 'Kuhinja Link', elements: [{ id: 'D1' }] };
    const p = (await call('POST', `/organizations/${org}/projects`, { name: 'Kuhinja Link', customer: 'Petrović', data }, a.accessToken)).body;

    expect((await call('GET', `/projects/${p.id}/share`, undefined, a.accessToken)).body).toEqual({ token: null });
    const made = await call('POST', `/projects/${p.id}/share`, undefined, a.accessToken);
    expect(made.body.token).toMatch(/^[\w-]{24}$/);
    expect((await call('POST', `/projects/${p.id}/share`, undefined, a.accessToken)).body.token).toBe(made.body.token); // same link again
    // the token does not move updatedAt (the live session's save base)
    expect((await call('GET', `/projects/${p.id}`, undefined, a.accessToken)).body.updatedAt).toBe(p.updatedAt);

    const open = await call('GET', `/share/${made.body.token}`); // no account
    expect(open.status).toBe(200);
    expect(open.body).toMatchObject({ name: 'Kuhinja Link', customer: 'Petrović', workshop: 'Radionica Link', data });

    expect((await call('POST', `/projects/${p.id}/share`, undefined, x.accessToken)).body).toEqual({ error: 'not_found' });
    expect((await call('GET', '/share/not-a-real-token-at-all-xx')).status).toBe(404);

    expect((await call('DELETE', `/projects/${p.id}/share`, undefined, a.accessToken)).status).toBe(204);
    expect((await call('GET', `/share/${made.body.token}`)).status).toBe(404);
  });
});

describe('Korisnici i uloge (members, invitations)', () => {
  it('owners invite up to the plan seats; a new address joins on its first sign-in; one owner always stays', async () => {
    const o = await signUp('vlasnik.tim@radionica.rs');
    const x = await signUp('majstor.tim@radionica.rs');
    const out = await signUp('strani.tim@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Tim radionica' }, o.accessToken)).body.id as string;
    const path = `/organizations/${org}`;

    expect((await call('POST', `${path}/invites`, { email: 'novi.tim@radionica.rs', role: 'owner' }, o.accessToken)).body).toEqual({ error: 'feature_locked' }); // roles: Premium
    const added = await call('POST', `${path}/invites`, { email: 'majstor.tim@radionica.rs' }, o.accessToken); // has an account: joins at once
    expect(added.body.member).toMatchObject({ email: 'majstor.tim@radionica.rs', role: 'designer' });
    expect((await call('POST', `${path}/invites`, { email: 'majstor.tim@radionica.rs' }, o.accessToken)).body).toEqual({ error: 'already_member' });
    expect((await call('POST', `${path}/invites`, { email: 'novi.tim@radionica.rs' }, x.accessToken)).body).toEqual({ error: 'owner_only' });
    const inv = await call('POST', `${path}/invites`, { email: 'novi.tim@radionica.rs' }, o.accessToken);
    expect(inv.status).toBe(201);
    expect(outbox.findLast(m => m.to === 'novi.tim@radionica.rs')!.text).toContain('/prijava?poziv=novi.tim%40radionica.rs');
    expect((await call('POST', `${path}/invites`, { email: 'cetvrti.tim@radionica.rs' }, o.accessToken)).body).toEqual({ error: 'users_limit' }); // Pro: 3 seats

    const team = (await call('GET', `${path}/members`, undefined, x.accessToken)).body;
    expect(team.members.map((m: { email: string }) => m.email).sort()).toEqual(['majstor.tim@radionica.rs', 'vlasnik.tim@radionica.rs']);
    expect(team.invites).toEqual([{ id: inv.body.invite.id, email: 'novi.tim@radionica.rs', role: 'designer' }]);
    expect((await call('GET', `${path}/members`, undefined, out.accessToken)).body).toEqual({ error: 'not_found' });

    // The invited address signs up without a workshop name: the first session claims the invitation.
    const n = await signUp('novi.tim@radionica.rs');
    expect((await call('GET', '/organizations', undefined, n.accessToken)).body.map((w: { name: string; role: string }) => [w.name, w.role])).toEqual([['Tim radionica', 'designer']]);
    expect((await call('GET', `${path}/members`, undefined, o.accessToken)).body.invites).toEqual([]);

    expect((await call('DELETE', `${path}/members/${(o.user as unknown as { _id: string })._id}`, undefined, o.accessToken)).body).toEqual({ error: 'last_owner' });
    expect((await call('PATCH', `${path}/members/${(o.user as unknown as { _id: string })._id}`, { role: 'designer' }, o.accessToken)).body).toEqual({ error: 'last_owner' });
    expect((await call('DELETE', `${path}/members/${added.body.member.id}`, undefined, n.accessToken)).body).toEqual({ error: 'owner_only' });
    expect((await call('DELETE', `${path}/members/${added.body.member.id}`, undefined, o.accessToken)).status).toBe(204);
    expect((await call('GET', `${path}/projects`, undefined, x.accessToken)).body).toEqual({ error: 'not_found' }); // removed: no access
  });
});

/** Asks for a sign-in link and opens it; returns the session. */
async function linkIn(mail: string) {
  expect((await call('POST', '/auth/link', { email: mail })).status).toBe(204);
  const r = await call('POST', '/auth/link/confirm', { token: tokenFrom(mail, 'link') });
  expect(r.status).toBe(200);
  return r.body as { accessToken: string; user: { email: string; kind: string; verified: boolean; hasPassword: boolean } };
}

describe('customers (sign-in link, own kitchens)', () => {

  it('an unknown address gets a customer account; the link signs in once', async () => {
    expect((await call('POST', '/auth/link', { email: 'nije-adresa' })).body).toEqual({ error: 'invalid_email' });
    expect((await call('POST', '/auth/link', { email: 'Ana.P@primer.rs' })).status).toBe(204);
    const token = tokenFrom('ana.p@primer.rs', 'link');
    const s = await call('POST', '/auth/link/confirm', { token });
    expect(s.body.user).toMatchObject({ email: 'ana.p@primer.rs', kind: 'customer', verified: true, hasPassword: false });
    expect((await call('POST', '/auth/link/confirm', { token })).body).toEqual({ error: 'invalid_token' }); // used
    expect((await call('POST', '/auth/link/confirm', { token: 'x.y.z' })).status).toBe(401);
    expect((await call('GET', '/organizations', undefined, s.body.accessToken)).body).toEqual([]); // no workshop
    // A link is not a session, a session is not a link.
    expect((await call('GET', '/auth/me', undefined, token)).status).toBe(401);
    expect((await call('POST', '/auth/link/confirm', { token: s.body.accessToken })).status).toBe(401);
  });

  it('the link carries where to go after signing in (a path of this site only)', async () => {
    const next = (mail: string) => new URL(outbox.findLast(m => m.to === mail)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get('next');
    await call('POST', '/auth/link', { email: 'next.a@primer.rs', next: '/kupac/posalji' });
    expect(next('next.a@primer.rs')).toBe('/kupac/posalji');
    await call('POST', '/auth/link', { email: 'next.b@primer.rs', next: '//zlo.example/x' });
    expect(next('next.b@primer.rs')).toBeNull();
  });

  it('kitchens belong to their customer: not to another customer, not to a workshop', async () => {
    const ana = await linkIn('ana.k@primer.rs');
    const marko = await linkIn('marko.k@primer.rs');
    const shop = await signUp('vlasnik.c@radionica.rs');
    await call('POST', '/organizations', { name: 'Radionica C' }, shop.accessToken);

    const data = { id: 'k1', name: 'Moja kuhinja — Ugaona (L)', elements: [] };
    const k = await call('POST', '/me/projects', { name: data.name, data }, ana.accessToken);
    expect(k.status).toBe(201);
    expect((await call('GET', '/me/projects', undefined, ana.accessToken)).body).toMatchObject([{ id: k.body.id, clientId: 'k1', name: data.name }]);
    expect((await call('PUT', `/projects/${k.body.id}`, { data: { ...data, elements: [{ id: 'D1' }] } }, ana.accessToken)).status).toBe(200);
    expect((await call('GET', `/projects/${k.body.id}`, undefined, ana.accessToken)).body.data.elements).toEqual([{ id: 'D1' }]);

    expect((await call('GET', '/me/projects', undefined, marko.accessToken)).body).toEqual([]);
    for (const t of [marko.accessToken, shop.accessToken]) {
      for (const [m, body] of [['GET'], ['PUT', { name: 'x' }], ['DELETE']] as const) {
        expect((await call(m, `/projects/${k.body.id}`, body, t)).body).toEqual({ error: 'not_found' });
      }
    }
    expect((await call('GET', '/me/projects')).status).toBe(401);
    expect((await call('DELETE', `/projects/${k.body.id}`, { name: 'x' }, ana.accessToken)).body).toEqual({ error: 'wrong_name' });
    expect((await call('DELETE', `/projects/${k.body.id}`, { name: data.name }, ana.accessToken)).status).toBe(204);
  });
});

describe('directory and requests (Pošalji → Upiti)', () => {
  it('listed workshops get requests; a workshop sees only its own, the e-mail after taking; the copy is its project', async () => {
    const shopA = await signUp('vlasnik.d@radionica.rs');
    const shopB = await signUp('vlasnik.e@radionica.rs');
    const a = (await call('POST', '/organizations', { name: 'Radionica D' }, shopA.accessToken)).body;
    const b = (await call('POST', '/organizations', { name: 'Radionica E' }, shopB.accessToken)).body;
    const hidden = (await call('POST', '/organizations', { name: 'Bez profila' }, shopB.accessToken)).body;

    // Profile: only members write it; a filled-in city puts the workshop in the public directory.
    expect((await call('PUT', `/organizations/${a.id}/profile`, { city: 'X' }, shopB.accessToken)).body).toEqual({ error: 'not_found' });
    const prof = await call('PUT', `/organizations/${a.id}/profile`, { name: 'Stolarija D', city: 'Novi Sad', about: 'Kuhinje po meri.', services: ['m', 'mo', 'zlo'], km: 30, leadFrom: 4, leadTo: 6 }, shopA.accessToken);
    expect(prof.body).toMatchObject({ name: 'Stolarija D', city: 'Novi Sad', services: ['m', 'mo'], km: 30, open: true });
    await call('PUT', `/organizations/${b.id}/profile`, { city: 'Futog' }, shopB.accessToken);
    const dir = (await call('GET', '/workshops')).body.map((w: { name: string }) => w.name);
    expect(dir).toEqual(expect.arrayContaining(['Stolarija D', 'Radionica E']));
    expect(dir).not.toContain('Bez profila');
    expect((await call('GET', `/workshops/${hidden.id}`)).status).toBe(404);

    const ana = await linkIn('ana.z@primer.rs');
    const other = await linkIn('marko.z@primer.rs');
    const k = (await call('POST', '/me/projects', { name: 'Moja kuhinja — Ugaona (L)', data: { id: 'kz', elements: [{ id: 'D1' }] } }, ana.accessToken)).body;

    expect((await call('POST', '/me/requests', { projectId: k.id, workshops: [] }, ana.accessToken)).body).toEqual({ error: 'missing_workshops' });
    expect((await call('POST', '/me/requests', { projectId: k.id, workshops: [a.id, b.id, hidden.id, a.id + 'x'] }, ana.accessToken)).body).toEqual({ error: 'too_many_workshops' });
    expect((await call('POST', '/me/requests', { projectId: k.id, workshops: [hidden.id] }, ana.accessToken)).body).toEqual({ error: 'workshop_unavailable' });
    expect((await call('POST', '/me/requests', { projectId: k.id, workshops: [a.id] }, other.accessToken)).body).toEqual({ error: 'not_found' }); // not their kitchen
    const sent = await call('POST', '/me/requests', { projectId: k.id, workshops: [a.id, b.id], message: 'Zid B nije ravan.' }, ana.accessToken);
    expect(sent.status).toBe(201);
    expect(sent.body.map((x: { workshop: string }) => x.workshop).sort()).toEqual(['Radionica E', 'Stolarija D']);
    // The customer keeps editing; the request keeps the kitchen as it was sent.
    await call('PUT', `/projects/${k.id}`, { data: { id: 'kz', elements: [] } }, ana.accessToken);

    const inboxA = (await call('GET', `/organizations/${a.id}/requests`, undefined, shopA.accessToken)).body;
    expect(inboxA).toHaveLength(1);
    expect(inboxA[0]).toMatchObject({ name: 'Moja kuhinja — Ugaona (L)', status: 'new', message: 'Zid B nije ravan.', others: 1, customer: 'ana.z', contact: null });
    expect(inboxA[0]).not.toHaveProperty('data');
    const reqA = inboxA[0].id;
    expect((await call('GET', `/requests/${reqA}`, undefined, shopA.accessToken)).body.data.elements).toEqual([{ id: 'D1' }]);
    // Another workshop, another customer: nothing.
    expect((await call('GET', `/organizations/${a.id}/requests`, undefined, shopB.accessToken)).body).toEqual({ error: 'not_found' });
    for (const t of [shopB.accessToken, other.accessToken]) {
      expect((await call('GET', `/requests/${reqA}`, undefined, t)).body).toEqual({ error: 'not_found' });
      expect((await call('POST', `/requests/${reqA}/take`, {}, t)).body).toEqual({ error: 'not_found' });
    }
    expect((await call('POST', `/requests/${reqA}/take`, {}, ana.accessToken)).body).toEqual({ error: 'not_found' }); // the customer cannot take it

    const taken = await call('POST', `/requests/${reqA}/take`, {}, shopA.accessToken);
    expect(taken.body).toMatchObject({ status: 'taken', contact: 'ana.z@primer.rs' });
    // Shared session: the workshop works on the customer's own kitchen (no copy), both edit it.
    expect(taken.body.workshopProjectId).toBe(k.id);
    expect((await call('GET', `/organizations/${a.id}/projects`, undefined, shopA.accessToken)).body).toMatchObject([{ id: k.id, name: 'Moja kuhinja — Ugaona (L)' }]);
    const cur = (await call('GET', `/projects/${k.id}`, undefined, shopA.accessToken)).body;
    expect(cur.data.elements).toEqual([]); // the kitchen as it is now (the request keeps it as sent)
    expect((await call('GET', `/projects/${k.id}?since=${cur.updatedAt}`, undefined, shopA.accessToken)).status).toBe(204); // live polling: unchanged
    const w = await call('PUT', `/projects/${k.id}`, { base: cur.updatedAt, data: { id: 'kz', elements: [{ id: 'G1' }] }, resume: { path: '/projekat' } }, shopA.accessToken);
    expect(w.status).toBe(200);
    expect((await call('PUT', `/projects/${k.id}`, { base: cur.updatedAt, data: { id: 'kz', elements: [] } }, ana.accessToken)).body).toEqual({ error: 'conflict' }); // stale: merge first
    const seen = (await call('GET', `/projects/${k.id}`, undefined, ana.accessToken)).body;
    expect(seen).toMatchObject({ data: { elements: [{ id: 'G1' }] } });
    expect(seen.resume).toBeUndefined(); // the workshop's last screen stays out of the customer's kitchen
    expect((await call('PUT', `/projects/${k.id}`, { base: seen.updatedAt, data: { id: 'kz', elements: [{ id: 'G1' }, { id: 'D3' }] } }, ana.accessToken)).status).toBe(200);
    // Both see who changed what (edits in the thread, merged per unit and person) and whether the other one is here.
    await call('PUT', `/projects/${k.id}`, { data: { id: 'kz', elements: [{ id: 'G1' }, { id: 'D3', width: 600 }] } }, ana.accessToken);
    await call('GET', `/requests/${reqA}/thread?live=1&screen=Prostor&typing=1`, undefined, ana.accessToken);
    const live = (await call('GET', `/requests/${reqA}/thread?live=1&read=0`, undefined, shopA.accessToken)).body;
    expect(live.messages.map((m: { side: string; kind: string; edit: { id: string; before: unknown; after: { width?: number } } }) => `${m.side}:${m.kind}:${m.edit.id}:${m.edit.before}:${m.edit.after?.width}`))
      .toEqual(['shop:edit:G1:null:undefined', 'cust:edit:D3:null:600']);
    expect(live).toMatchObject({ unread: 0, here: { screen: 'Prostor', typing: true, name: 'ana.z' } }); // edits are not unread messages
    await call('PUT', `/projects/${k.id}`, { data: { id: 'kz', elements: [{ id: 'D3', width: 600 }] } }, shopA.accessToken);
    const after = (await call('GET', `/requests/${reqA}/thread`, undefined, ana.accessToken)).body;
    expect(after.messages.map((m: { edit: { id: string } }) => m.edit.id)).toEqual(['D3']); // G1 added and removed again by the same person: nothing left
    expect(after.messages[0].by).toBe('ana.z');
    expect((await call('DELETE', `/projects/${k.id}`, undefined, shopA.accessToken)).body).toEqual({ error: 'owner_only' });
    expect((await call('GET', `/projects/${k.id}`, undefined, shopB.accessToken)).status).toBe(404); // a workshop that did not take it
    expect((await call('POST', `/requests/${reqA}/take`, {}, shopA.accessToken)).body.workshopProjectId).toBe(k.id); // once
    expect((await call('POST', `/requests/${reqA}/decline`, {}, shopA.accessToken)).body).toEqual({ error: 'request_taken' });

    const reqB = (await call('GET', `/organizations/${b.id}/requests`, undefined, shopB.accessToken)).body[0].id;
    expect((await call('POST', `/requests/${reqB}/decline`, { reason: 'Ne radim u tom mestu' }, shopB.accessToken)).body).toMatchObject({ status: 'declined', declineReason: 'Ne radim u tom mestu', contact: null });
    expect((await call('GET', '/me/requests', undefined, ana.accessToken)).body.map((x: { workshop: string; status: string }) => `${x.workshop}:${x.status}`).sort())
      .toEqual(['Radionica E:declined', 'Stolarija D:taken']);

    // A paused workshop takes no new requests.
    await call('PUT', `/organizations/${a.id}/profile`, { city: 'Novi Sad', open: false }, shopA.accessToken);
    expect((await call('POST', '/me/requests', { projectId: k.id, workshops: [a.id] }, ana.accessToken)).body).toEqual({ error: 'workshop_unavailable' });
  });
});

describe('offers (Upiti → Ponude)', () => {
  it('a workshop sends versions for a taken request; only its customer accepts (undo once), nobody else sees it', async () => {
    const shop = await signUp('vlasnik.f@radionica.rs');
    const rival = await signUp('vlasnik.g@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Radionica F' }, shop.accessToken)).body;
    await call('PUT', `/organizations/${org.id}/profile`, { city: 'Novi Sad' }, shop.accessToken);
    await call('POST', '/organizations', { name: 'Radionica G' }, rival.accessToken);
    const ana = await linkIn('ana.o@primer.rs');
    const other = await linkIn('marko.o@primer.rs');
    const k = (await call('POST', '/me/projects', { name: 'Moja kuhinja — Prava', data: { id: 'ko', elements: [] } }, ana.accessToken)).body;
    await call('POST', '/me/requests', { projectId: k.id, workshops: [org.id] }, ana.accessToken);
    const req = (await call('GET', `/organizations/${org.id}/requests`, undefined, shop.accessToken)).body[0];

    const offer = { total: 26806600, vatPct: 20, validDays: 14, advancePct: 40, included: 'elementi, radna ploča, okov, montaža', excluded: 'aparati', leadTime: '5 nedelja od merenja' };
    expect((await call('POST', `/requests/${req.id}/offers`, offer, shop.accessToken)).body).toEqual({ error: 'request_not_taken' });
    await call('POST', `/requests/${req.id}/take`, {}, shop.accessToken);
    expect((await call('POST', `/requests/${req.id}/offers`, { ...offer, total: 0 }, shop.accessToken)).body).toEqual({ error: 'missing_total' });
    expect((await call('POST', `/requests/${req.id}/offers`, offer, rival.accessToken)).body).toEqual({ error: 'not_found' });
    expect((await call('POST', `/requests/${req.id}/offers`, offer, ana.accessToken)).body).toEqual({ error: 'not_found' });
    const v1 = (await call('POST', `/requests/${req.id}/offers`, offer, shop.accessToken)).body;
    expect(v1).toMatchObject({ version: 1, total: 26806600, advancePct: 40, status: 'sent' });
    const v2 = (await call('POST', `/requests/${req.id}/offers`, { ...offer, total: 27000000 }, shop.accessToken)).body;
    expect(v2).toMatchObject({ version: 2, status: 'sent' });

    // The customer sees the latest version on their request; v1 is closed.
    const mine = (await call('GET', '/me/requests', undefined, ana.accessToken)).body;
    expect(mine[0]).toMatchObject({ workshop: 'Radionica F', status: 'taken', offer: { id: v2.id, version: 2, total: 27000000 } });
    expect((await call('POST', `/offers/${v1.id}/accept`, {}, ana.accessToken)).body).toEqual({ error: 'offer_closed' });
    for (const t of [other.accessToken, shop.accessToken, rival.accessToken]) {
      expect((await call('POST', `/offers/${v2.id}/accept`, {}, t)).body).toEqual({ error: 'not_found' });
    }
    const ok = await call('POST', `/offers/${v2.id}/accept`, {}, ana.accessToken);
    expect(ok.body).toMatchObject({ status: 'accepted' });
    expect(ok.body.undoUntil).toBeTruthy();
    expect((await call('GET', `/organizations/${org.id}/requests`, undefined, shop.accessToken)).body[0].offer).toMatchObject({ version: 2, status: 'accepted' });
    expect((await call('POST', `/requests/${req.id}/offers`, offer, shop.accessToken)).body).toEqual({ error: 'offer_accepted' });
    expect((await call('POST', `/offers/${v2.id}/undo`, {}, ana.accessToken)).body).toMatchObject({ status: 'sent' });
    expect((await call('POST', `/offers/${v2.id}/undo`, {}, ana.accessToken)).body).toEqual({ error: 'undo_expired' });
    expect((await call('POST', `/offers/${v2.id}/decline`, {}, ana.accessToken)).body).toMatchObject({ status: 'declined' });
    expect((await call('POST', `/offers/${v2.id}/accept`, {}, ana.accessToken)).body).toEqual({ error: 'offer_closed' });
  });
});

describe('offer PDF', () => {
  it('the workshop sends its quote PDF; the customer and the workshop get it back, nobody else', async () => {
    const shop = await signUp('vlasnik.p@radionica.rs');
    const rival = await signUp('vlasnik.r@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Radionica P' }, shop.accessToken)).body;
    await call('PUT', `/organizations/${org.id}/profile`, { city: 'Niš' }, shop.accessToken);
    await call('POST', '/organizations', { name: 'Radionica R' }, rival.accessToken);
    const ana = await linkIn('ana.p@primer.rs');
    const k = (await call('POST', '/me/projects', { name: 'Moja kuhinja — Prava', data: { id: 'kp', elements: [] } }, ana.accessToken)).body;
    await call('POST', '/me/requests', { projectId: k.id, workshops: [org.id] }, ana.accessToken);
    const req = (await call('GET', `/organizations/${org.id}/requests`, undefined, shop.accessToken)).body[0];
    await call('POST', `/requests/${req.id}/take`, {}, shop.accessToken);
    const pdf = Buffer.from('%PDF-1.7 test').toString('base64');
    const bad = (await call('POST', `/requests/${req.id}/offers`, { total: 100000, pdf: Buffer.from('<html>').toString('base64') }, shop.accessToken)).body;
    expect(bad.hasPdf).toBe(false); // not a PDF: offer sent without it
    const o = (await call('POST', `/requests/${req.id}/offers`, { total: 100000, pdf }, shop.accessToken)).body;
    expect(o).toMatchObject({ version: 2, hasPdf: true });
    expect(o.pdf).toBeUndefined();
    for (const t of [ana.accessToken, shop.accessToken]) {
      const r = await fetch(`${base}/offers/${o.id}/pdf`, { headers: { Authorization: `Bearer ${t}` } });
      expect(r.headers.get('content-type')).toContain('application/pdf');
      expect(await r.text()).toBe('%PDF-1.7 test');
    }
    expect((await fetch(`${base}/offers/${o.id}/pdf`, { headers: { Authorization: `Bearer ${rival.accessToken}` } })).status).toBe(404);
    expect((await call('GET', '/me/requests', undefined, ana.accessToken)).body[0].offer).toMatchObject({ hasPdf: true });
  });
});

describe('room photos', () => {
  it('photos go with the request to every chosen workshop; only images; only its customer and those workshops see them', async () => {
    const shop = await signUp('vlasnik.foto@radionica.rs');
    const rival = await signUp('vlasnik.foto2@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Radionica F' }, shop.accessToken)).body;
    await call('PUT', `/organizations/${org.id}/profile`, { city: 'Subotica' }, shop.accessToken);
    await call('POST', '/organizations', { name: 'Radionica G' }, rival.accessToken);
    const ana = await linkIn('ana.foto@primer.rs');
    const k = (await call('POST', '/me/projects', { name: 'Moja kuhinja — Prava', data: { id: 'kf', elements: [] } }, ana.accessToken)).body;
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('slika')]);
    const send = (photos: unknown[]) => call('POST', '/me/requests', { projectId: k.id, workshops: [org.id], photos }, ana.accessToken);
    expect((await send([Buffer.from('<svg/>').toString('base64')])).body).toEqual({ error: 'bad_photo' });
    expect((await send(Array(6).fill(jpg.toString('base64')))).body).toEqual({ error: 'too_many_photos' });
    expect((await send([jpg.toString('base64')])).status).toBe(201);
    const req = (await call('GET', `/organizations/${org.id}/requests`, undefined, shop.accessToken)).body[0];
    expect(req.photos).toBe(1);
    for (const t of [ana.accessToken, shop.accessToken]) {
      const r = await fetch(`${base}/requests/${req.id}/photos/0`, { headers: { Authorization: `Bearer ${t}` } });
      expect(r.headers.get('content-type')).toContain('image/jpeg');
      expect(Buffer.from(await r.arrayBuffer()).equals(jpg)).toBe(true);
    }
    expect((await fetch(`${base}/requests/${req.id}/photos/0`, { headers: { Authorization: `Bearer ${rival.accessToken}` } })).status).toBe(404);
    expect((await fetch(`${base}/requests/${req.id}/photos/1`, { headers: { Authorization: `Bearer ${shop.accessToken}` } })).status).toBe(404);
  });
});

describe('unread messages', () => {
  it('each side counts what it has not seen; one e-mail per unseen run, again after the thread is opened', async () => {
    const shop = await signUp('vlasnik.u@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Radionica U' }, shop.accessToken)).body;
    await call('PUT', `/organizations/${org.id}/profile`, { city: 'Niš' }, shop.accessToken);
    const ana = await linkIn('ana.u@primer.rs');
    const k = (await call('POST', '/me/projects', { name: 'Moja kuhinja — Prava', data: { id: 'ku', elements: [] } }, ana.accessToken)).body;
    await call('POST', '/me/requests', { projectId: k.id, workshops: [org.id] }, ana.accessToken);
    const id = (await call('GET', `/organizations/${org.id}/requests`, undefined, shop.accessToken)).body[0].id;
    const shopUnread = async () => (await call('GET', `/organizations/${org.id}/requests`, undefined, shop.accessToken)).body[0].unread;
    const anaUnread = async () => (await call('GET', '/me/requests', undefined, ana.accessToken)).body[0].unread;
    const mails = (to: string) => outbox.filter(m => m.to === to && m.subject.startsWith('Nova poruka')).length;

    await call('POST', `/requests/${id}/messages`, { text: 'Zid B nije ravan.' }, ana.accessToken);
    await call('POST', `/requests/${id}/messages`, { text: 'I prozor je niži.' }, ana.accessToken);
    expect([await shopUnread(), await anaUnread()]).toEqual([2, 0]);
    expect(mails('vlasnik.u@radionica.rs')).toBe(1); // the second waits until the thread is opened
    expect(outbox.findLast(m => m.to === 'vlasnik.u@radionica.rs')!.text).toContain(`/saradnja/${id}`);

    await call('GET', `/requests/${id}/thread`, undefined, shop.accessToken);
    expect(await shopUnread()).toBe(0);
    await call('POST', `/requests/${id}/messages`, { text: 'Važi, dolazim u sredu.' }, shop.accessToken);
    expect([await shopUnread(), await anaUnread()]).toEqual([0, 1]);
    expect(mails('ana.u@primer.rs')).toBe(1);
    await call('POST', `/requests/${id}/messages`, { text: 'Opet zid B.' }, ana.accessToken);
    expect(mails('vlasnik.u@radionica.rs')).toBe(2); // opened since the last e-mail
    expect(await anaUnread()).toBe(0); // writing marks her side read
  });
});

describe('Saradnja (messages)', () => {
  it('both sides write on a request; nobody else reads or writes', async () => {
    const shop = await signUp('vlasnik.h@radionica.rs');
    const rival = await signUp('vlasnik.i@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Radionica H' }, shop.accessToken)).body;
    await call('PUT', `/organizations/${org.id}/profile`, { city: 'Novi Sad' }, shop.accessToken);
    await call('POST', '/organizations', { name: 'Radionica I' }, rival.accessToken);
    const ana = await linkIn('ana.s@primer.rs');
    const other = await linkIn('marko.s@primer.rs');
    const sent = { id: 'ks', elements: [{ id: 'D1', wallId: 'A', offset: 0, width: 600 }, { id: 'D2', wallId: 'A', offset: 600, width: 800 }] };
    const k = (await call('POST', '/me/projects', { name: 'Moja kuhinja — Prava', data: sent }, ana.accessToken)).body;
    await call('POST', '/me/requests', { projectId: k.id, workshops: [org.id] }, ana.accessToken);
    const req = (await call('GET', `/organizations/${org.id}/requests`, undefined, shop.accessToken)).body[0];

    expect((await call('POST', `/requests/${req.id}/messages`, { text: 'Zid B nije ravan.' }, ana.accessToken)).status).toBe(201);
    expect((await call('POST', `/requests/${req.id}/messages`, { text: '  ' }, ana.accessToken)).body).toEqual({ error: 'missing_text' });
    expect((await call('POST', `/requests/${req.id}/messages`, { text: 'Dodaćemo lajsnu.' }, shop.accessToken)).status).toBe(201);
    for (const t of [rival.accessToken, other.accessToken]) {
      expect((await call('GET', `/requests/${req.id}/thread`, undefined, t)).body).toEqual({ error: 'not_found' });
      expect((await call('POST', `/requests/${req.id}/messages`, { text: 'x' }, t)).body).toEqual({ error: 'not_found' });
    }
    const t1 = (await call('GET', `/requests/${req.id}/thread`, undefined, ana.accessToken)).body;
    expect(t1).toMatchObject({ side: 'cust', workshop: 'Radionica H', customer: 'ana.s', kitchenId: k.id });
    expect(t1.messages.map((m: { side: string; text: string }) => `${m.side}:${m.text}`)).toEqual(['cust:Zid B nije ravan.', 'shop:Dodaćemo lajsnu.']);
    expect(t1.workshopProjectId).toBeUndefined();

    await call('POST', `/requests/${req.id}/take`, {}, shop.accessToken);
    expect((await call('GET', `/requests/${req.id}/thread`, undefined, shop.accessToken)).body).toMatchObject({ side: 'shop', workshopProjectId: k.id, kitchenId: k.id });
    expect((await call('POST', `/requests/${req.id}/proposals`, { data: sent, items: [{ id: 'D1', title: 'x' }] }, shop.accessToken)).status).toBe(404); // proposals are gone (shared session)
  });
});

describe('one conversation per customer + workshop', () => {
  it('two kitchens with the same workshop share one chat and its read marks; another workshop has its own', async () => {
    const shop = await signUp('vlasnik.par1@radionica.rs'), rival = await signUp('vlasnik.par2@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Radionica P' }, shop.accessToken)).body;
    const org2 = (await call('POST', '/organizations', { name: 'Radionica Q' }, rival.accessToken)).body;
    for (const [o, t] of [[org, shop], [org2, rival]] as const) await call('PUT', `/organizations/${o.id}/profile`, { city: 'Beograd' }, t.accessToken);
    const ana = await linkIn('ana.par@primer.rs');
    const send = async (name: string, shops: string[]) => {
      const k = (await call('POST', '/me/projects', { name, data: { id: name, elements: [] } }, ana.accessToken)).body;
      await call('POST', '/me/requests', { projectId: k.id, workshops: shops }, ana.accessToken);
    };
    await send('Kuhinja', [org.id, org2.id]);
    await send('Plakar', [org.id]);
    const mine = (await call('GET', '/me/requests', undefined, ana.accessToken)).body as { id: string; name: string; workshopId: string }[];
    const kuhinja = mine.find(r => r.name === 'Kuhinja' && r.workshopId === org.id)!.id, plakar = mine.find(r => r.name === 'Plakar')!.id;
    const kuhinjaQ = mine.find(r => r.name === 'Kuhinja' && r.workshopId === org2.id)!.id;

    await call('POST', `/requests/${kuhinja}/messages`, { text: 'Za kuhinju.' }, ana.accessToken);
    await call('POST', `/requests/${plakar}/messages`, { text: 'Za plakar.' }, ana.accessToken);
    await call('POST', `/requests/${kuhinjaQ}/messages`, { text: 'Drugoj radionici.' }, ana.accessToken);
    const msgs = async (id: string, t: string) => ((await call('GET', `/requests/${id}/thread?read=0`, undefined, t)).body.messages as { text: string; kitchen?: string }[]).map(m => `${m.text}${m.kitchen ? ` (${m.kitchen})` : ''}`);
    expect(await msgs(kuhinja, shop.accessToken)).toEqual(['Za kuhinju.', 'Za plakar. (Plakar)']);
    expect(await msgs(plakar, shop.accessToken)).toEqual(['Za kuhinju. (Kuhinja)', 'Za plakar.']);
    expect(await msgs(kuhinjaQ, rival.accessToken)).toEqual(['Drugoj radionici.']);

    // unread: the pair's 2 counted once in the inbox, cleared for both kitchens by opening either
    const inbox = async () => ((await call('GET', `/organizations/${org.id}/requests`, undefined, shop.accessToken)).body as { unread: number }[]).map(r => r.unread);
    expect(await inbox()).toEqual([2, 0]);
    await call('GET', `/requests/${plakar}/thread`, undefined, shop.accessToken);
    expect(await inbox()).toEqual([0, 0]);
    expect(((await call('GET', `/organizations/${org2.id}/requests`, undefined, rival.accessToken)).body as { unread: number }[])[0].unread).toBe(1);
  });
});

describe('store (workshop and user data beside the projects)', () => {
  it('members share the workshop keys; another workshop reads and writes none of them; /me is per user', async () => {
    const a = await signUp('vlasnik.store@radionica.rs');
    const d = await signUp('majstor.store@radionica.rs');
    const b = await signUp('strani.store@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Store A' }, a.accessToken)).body.id as string;
    await call('POST', '/organizations', { name: 'Store B' }, b.accessToken);
    await call('POST', `/organizations/${org}/invites`, { email: 'majstor.store@radionica.rs' }, a.accessToken);
    const path = `/organizations/${org}/store`;

    const prices = { prices: { 'sheet.iv18': 450000 }, marginPct: 25 };
    const put = await call('PUT', `${path}/prices`, { data: prices }, a.accessToken);
    expect(put.body).toMatchObject({ key: 'prices' });
    expect((await call('GET', `${path}/prices`, undefined, d.accessToken)).body.data).toEqual(prices); // a designer of the workshop sees it
    expect((await call('PUT', `${path}/quote:p1`, { data: { total: 100 } }, d.accessToken)).status).toBe(200);
    expect((await call('GET', path, undefined, a.accessToken)).body.map((x: { key: string }) => x.key).sort()).toEqual(['prices', 'quote:p1']);

    for (const [m, p, body] of [['GET', path], ['GET', `${path}/prices`], ['PUT', `${path}/prices`, { data: {} }], ['DELETE', `${path}/prices`]] as const)
      expect((await call(m, p, body, b.accessToken)).body, `${m} ${p}`).toEqual({ error: 'not_found' });
    expect((await call('GET', `${path}/prices`, undefined, a.accessToken)).body.data).toEqual(prices); // B's delete did nothing
    expect((await call('PUT', `${path}/bad key`, { data: 1 }, a.accessToken)).body).toEqual({ error: 'invalid_key' });
    expect((await call('GET', path)).status).toBe(401);

    // /me: each user's own.
    await call('PUT', '/me/store/prefs', { data: { 'kroj.help': 'off' } }, a.accessToken);
    expect((await call('GET', '/me/store/prefs', undefined, a.accessToken)).body.data).toEqual({ 'kroj.help': 'off' });
    expect((await call('GET', '/me/store/prefs', undefined, d.accessToken)).status).toBe(404);
    expect((await call('DELETE', `${path}/quote:p1`, undefined, a.accessToken)).status).toBe(204);
    expect((await call('GET', path, undefined, a.accessToken)).body.map((x: { key: string }) => x.key)).toEqual(['prices']);
  });

  it('versions: a write from a stale base gets 409 with the current value; without base the write wins (old clients)', async () => {
    const a = await signUp('vlasnik.verzija@radionica.rs');
    const d = await signUp('majstor.verzija@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Verzija A' }, a.accessToken)).body.id as string;
    await call('POST', `/organizations/${org}/invites`, { email: 'majstor.verzija@radionica.rs' }, a.accessToken);
    const path = `/organizations/${org}/store/templates`;

    const first = await call('PUT', path, { data: ['A'], base: 0 }, a.accessToken);
    expect(first.body).toMatchObject({ key: 'templates', version: 1 });
    expect((await call('PUT', path, { data: ['B'], base: 0 }, d.accessToken)).body).toMatchObject({ error: 'conflict', current: { data: ['A'], version: 1 } }); // both started from nothing
    expect((await call('PUT', path, { data: ['A', 'B'], base: 1 }, d.accessToken)).body.version).toBe(2); // merged, sent again
    const stale = await call('PUT', path, { data: ['A', 'C'], base: 1 }, a.accessToken);
    expect(stale.status).toBe(409);
    expect(stale.body.current).toMatchObject({ data: ['A', 'B'], version: 2 });
    expect((await call('GET', path, undefined, a.accessToken)).body).toMatchObject({ data: ['A', 'B'], version: 2 });
    expect((await call('GET', `/organizations/${org}/store`, undefined, a.accessToken)).body).toEqual([expect.objectContaining({ key: 'templates', version: 2 })]);
    expect((await call('PUT', path, { data: ['X'] }, a.accessToken)).body.version).toBe(3); // no base: wins
    expect((await call('PUT', path, { data: ['X'], base: -1 }, a.accessToken)).body).toEqual({ error: 'invalid_base' });
    expect((await call('PUT', '/me/store/prefs', { data: {}, base: 0 }, a.accessToken)).body.version).toBe(1);
    expect((await call('PUT', '/me/store/prefs', { data: {}, base: 0 }, a.accessToken)).status).toBe(409);
  });

  it('grants: the owner switches the plan, a designer or another workshop cannot, unknown products are refused', async () => {
    const a = await signUp('vlasnik.plan@radionica.rs');
    const d = await signUp('majstor.plan@radionica.rs');
    const b = await signUp('strani.plan@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Plan A' }, a.accessToken)).body.id as string;
    await call('POST', `/organizations/${org}/invites`, { email: 'majstor.plan@radionica.rs' }, a.accessToken);
    const grants = [{ product: 'start', from: '2026-11-30' }, { product: 'addon.cnc', from: '2026-11-30' }];
    expect((await call('PUT', `/organizations/${org}/grants`, { grants }, d.accessToken)).body).toEqual({ error: 'owner_only' });
    expect((await call('PUT', `/organizations/${org}/grants`, { grants }, b.accessToken)).body).toEqual({ error: 'not_found' });
    expect((await call('PUT', `/organizations/${org}/grants`, { grants: [{ product: 'free.all', from: '2026-11-30' }] }, a.accessToken)).body).toEqual({ error: 'invalid_grants' });
    const r = await call('PUT', `/organizations/${org}/grants`, { grants }, a.accessToken);
    expect(r.body.grants).toEqual(grants);
    expect(r.body.features).toContain('export.cnc');
    expect(r.body.features).not.toContain('cutlist'); // Pro trial dropped with the switch to Start
  });
});

describe('catalogue and suppliers (docs/ADMIN_KATALOG.md §8)', () => {
  it('members add and edit, another workshop sees nothing, only the owner deletes; price history; one default per role; 409 on a stale base', async () => {
    const a = await signUp('vlasnik.kat@radionica.rs');
    const d = await signUp('majstor.kat@radionica.rs');
    const b = await signUp('strani.kat@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Katalog A' }, a.accessToken)).body.id as string;
    await call('POST', '/organizations', { name: 'Katalog B' }, b.accessToken);
    await call('POST', `/organizations/${org}/invites`, { email: 'majstor.kat@radionica.rs' }, a.accessToken);

    const sup = await call('POST', `/organizations/${org}/suppliers`, { name: 'Okov Centar', pib: '101234567', email: 'Prodaja@Okov.rs', categories: ['hardware', 'hardware'] }, d.accessToken);
    expect(sup.status).toBe(201);
    expect(sup.body).toMatchObject({ name: 'Okov Centar', email: 'prodaja@okov.rs', categories: ['hardware'], archived: false });
    expect((await call('POST', `/organizations/${org}/suppliers`, { name: 'X', pib: '12' }, a.accessToken)).body).toEqual({ error: 'invalid_pib' });

    const hinge = { category: 'hardware', sub: 'sarka', code: '71B3550', name: 'Blum Clip top 110°', maker: 'Blum', unit: 'komplet', price: 42000,
      attrs: { ugao: 110, usporivac: true }, role: 'hingeSet', isDefault: true, supplierPrices: [{ supplierId: sup.body.id, price: 41000, validFrom: '2026-11-30' }] };
    const h1 = await call('POST', `/organizations/${org}/catalog`, hinge, d.accessToken);
    expect(h1.status).toBe(201);
    expect(h1.body).toMatchObject({ name: 'Blum Clip top 110°', price: 42000, isDefault: true, attrs: { ugao: 110 } });
    expect(h1.body).not.toHaveProperty('organizationId');
    for (const [bad, err] of [[{ price: 1.5 }, 'invalid_price'], [{ unit: 'tona' }, 'invalid_unit'], [{ category: 'x' }, 'invalid_category'], [{ attrs: { a: { b: 1 } } }, 'invalid_attrs'], [{ name: ' ' }, 'missing_name']] as const)
      expect((await call('POST', `/organizations/${org}/catalog`, { ...hinge, ...bad }, a.accessToken)).body).toEqual({ error: err });

    // A second default hinge takes the role over.
    const h2 = (await call('POST', `/organizations/${org}/catalog`, { ...hinge, code: 'H2', name: 'Hettich Sensys', price: 38000 }, a.accessToken)).body;
    const h1now = (await call('GET', `/catalog/${h1.body.id}`, undefined, a.accessToken)).body;
    expect(h1now.isDefault).toBe(false);
    expect(h2.isDefault).toBe(true);
    expect((await call('PUT', `/catalog/${h1.body.id}`, { price: 1, base: h1.body.updatedAt }, a.accessToken)).status).toBe(409); // changed by the takeover

    // Edit: price history; a stale base is refused with the current item; null clears a field.
    const e = await call('PUT', `/catalog/${h1.body.id}`, { price: 45000, code: null, base: h1now.updatedAt }, d.accessToken);
    expect(e.status).toBe(200);
    expect(e.body.price).toBe(45000);
    expect(e.body).not.toHaveProperty('code');
    const stale = await call('PUT', `/catalog/${h1.body.id}`, { price: 1, base: h1now.updatedAt }, a.accessToken);
    expect(stale.status).toBe(409);
    expect(stale.body.current.price).toBe(45000);
    expect((await call('GET', `/catalog/${h1.body.id}/prices`, undefined, a.accessToken)).body.map((c: { old?: number; new: number }) => [c.old ?? null, c.new])).toEqual([[42000, 45000], [null, 42000]]);

    // Archive hides it from the list unless asked.
    await call('PUT', `/catalog/${h1.body.id}`, { archived: true }, d.accessToken);
    expect((await call('GET', `/organizations/${org}/catalog`, undefined, d.accessToken)).body.map((x: { name: string }) => x.name)).toEqual(['Hettich Sensys']);
    expect((await call('GET', `/organizations/${org}/catalog?archived=1&category=hardware`, undefined, d.accessToken)).body).toHaveLength(2);
    expect((await call('GET', `/organizations/${org}/catalog?category=board`, undefined, d.accessToken)).body).toHaveLength(0);

    // Another workshop: 404 everywhere, nothing changes.
    for (const [m, p, body] of [['GET', `/organizations/${org}/catalog`], ['POST', `/organizations/${org}/catalog`, hinge], ['GET', `/catalog/${h2.id}`], ['PUT', `/catalog/${h2.id}`, { price: 1 }],
      ['DELETE', `/catalog/${h2.id}`], ['GET', `/catalog/${h2.id}/prices`], ['GET', `/suppliers/${sup.body.id}`], ['PUT', `/suppliers/${sup.body.id}`, { name: 'Y' }], ['DELETE', `/suppliers/${sup.body.id}`]] as const)
      expect((await call(m, p, body, b.accessToken)).body, `${m} ${p}`).toEqual({ error: 'not_found' });
    expect((await call('GET', `/organizations/${org}/catalog`)).status).toBe(401);

    // Delete: the owner only.
    expect((await call('DELETE', `/catalog/${h2.id}`, undefined, d.accessToken)).body).toEqual({ error: 'owner_only' });
    expect((await call('DELETE', `/catalog/${h2.id}`, undefined, a.accessToken)).status).toBe(204);
    expect((await call('GET', `/catalog/${h2.id}`, undefined, a.accessToken)).status).toBe(404);
    expect((await call('DELETE', `/suppliers/${sup.body.id}`, undefined, a.accessToken)).status).toBe(204);
    expect((await call('GET', `/organizations/${org}/suppliers`, undefined, a.accessToken)).body).toEqual([]);
  });
});

describe('catalogue import (docs/ADMIN_KATALOG.md §6)', () => {
  const rowsOf = (s: ImportSection, text = readFileSync(new URL(`../../../fixtures/import/${s === 'cenovnik' ? 'cenovnik-dobavljaca' : s}.csv`, import.meta.url), 'utf8')) => {
    const t = parseCsv(text); return rowsToRecords(s, t, autoMap(s, t[0]));
  };
  it('every template: dry run writes nothing, apply writes it, a second run is all "same"; supplier prices; archive missing; isolation', async () => {
    const a = await signUp('vlasnik.uvoz@radionica.rs');
    const b = await signUp('strani.uvoz@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Uvoz A' }, a.accessToken)).body.id as string;
    await call('POST', '/organizations', { name: 'Uvoz B' }, b.accessToken);
    const imp = (section: ImportSection, rows: unknown[], extra: Record<string, unknown> = {}, t = a.accessToken) => call('POST', `/organizations/${org}/import`, { section, rows, ...extra }, t);

    expect((await imp('okov', rowsOf('okov'), {}, b.accessToken)).body).toEqual({ error: 'not_found' });
    expect((await imp('nesto' as ImportSection, [])).body).toEqual({ error: 'invalid_section' });

    const dry = await imp('okov', rowsOf('okov'));
    expect(dry.body.counts).toEqual({ new: 4, update: 0, same: 0, error: 0, archived: 0 });
    expect(dry.body.rows[0]).toMatchObject({ line: 2, status: 'new', newSupplier: 'Okov Centar' });
    expect((await call('GET', `/organizations/${org}/catalog`, undefined, a.accessToken)).body).toEqual([]);
    expect((await call('GET', `/organizations/${org}/suppliers`, undefined, a.accessToken)).body).toEqual([]);

    for (const s of ['dobavljaci', 'ploce', 'kant', 'okov', 'repro', 'aparati', 'usluge'] as const) {
      const n = rowsOf(s).length, r = await imp(s, rowsOf(s), { apply: true });
      expect(r.body.counts, s).toEqual({ new: n, update: 0, same: 0, error: 0, archived: 0 });
      expect((await imp(s, rowsOf(s))).body.counts, `${s} again`).toEqual({ new: 0, update: 0, same: n, error: 0, archived: 0 });
    }
    const list = (await call('GET', `/organizations/${org}/catalog`, undefined, a.accessToken)).body as { code: string; price?: number; supplierPrices: { supplierId: string; price: number }[]; attrs: Record<string, unknown> }[];
    expect(list).toHaveLength(4 + 3 + 4 + 3 + 2 + 3);
    const sups = (await call('GET', `/organizations/${org}/suppliers`, undefined, a.accessToken)).body as { id: string; name: string }[];
    expect(sups.map(s => s.name).sort()).toEqual(['Drvo Promet', 'Okov Centar', 'Pilana Jovanović']); // "Drvo Promet" came from ploce.csv
    const hinge = list.find(i => i.code === '71B3550')!;
    expect(hinge).toMatchObject({ price: 69000, attrs: { ugao: 110, usporivac: true, slika: '71b3550.jpg' } });
    expect(hinge.supplierPrices).toEqual([{ supplierId: sups.find(s => s.name === 'Okov Centar')!.id, price: 69000 }]);
    expect(list.find(i => i.code === 'SMV4HTX31E')!.price).toBe(5999000);

    // Supplier price list: matched by our code, sets the supplier's code, price and date.
    const sp = await imp('cenovnik', rowsOf('cenovnik'), { apply: true });
    expect(sp.body.counts).toEqual({ new: 0, update: 3, same: 0, error: 0, archived: 0 });
    expect(sp.body.rows[2]).toMatchObject({ status: 'update', oldPrice: 69000, newPrice: 67500 });
    const h = (await call('GET', `/catalog/${sp.body.rows[2].id as string}`, undefined, a.accessToken)).body;
    expect(h.supplierPrices).toEqual([{ supplierId: sups.find(s => s.name === 'Okov Centar')!.id, code: 'OC-71B3550', price: 67500, validFrom: '2026-11-15' }]);
    expect(h.price).toBe(69000); // our price stays; the supplier's is beside it
    expect((await imp('cenovnik', rowsOf('cenovnik'))).body.counts.same).toBe(3); // now matched by the supplier's code

    // A changed price, a bad row, a duplicate; "archive what is not in the file".
    const okov = rowsOf('okov', 'sifra;naziv;podkategorija;jedinica;cena_rsd;dobavljac\n71B3550;Šarka CLIP top BLUMOTION 110° na rub + pločica;sarka;komplet;720,00;Okov Centar\nX1;Nova;sarka;tona;1;\n71B3550;dupla;sarka;kom;1;\nX2;Bez cene;sarka;kom;abc;\n');
    const r = await imp('okov', okov, { missing: 'archive' });
    expect(r.body.rows).toEqual([
      { line: 2, status: 'update', id: h.id, oldPrice: 69000, newPrice: 72000 },
      { line: 3, status: 'error', error: 'invalid_unit' },
      { line: 4, status: 'error', error: 'duplicate_row' },
      { line: 5, status: 'error', error: 'cena nije broj' },
    ]);
    expect(r.body.counts.archived).toBe(3);
    await imp('okov', okov, { missing: 'archive', apply: true });
    expect((await call('GET', `/organizations/${org}/catalog?category=hardware`, undefined, a.accessToken)).body.map((i: { code: string }) => i.code)).toEqual(['71B3550']);
    expect((await call('GET', `/catalog/${h.id}/prices`, undefined, a.accessToken)).body.map((c: { new: number; source: string }) => `${c.source}:${c.new}`)).toEqual(['uvoz:72000', 'uvoz:69000']);
  });
});

describe('catalogue pictures (docs/ADMIN_KATALOG.md §7)', () => {
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(40, 1)]).toString('base64');
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(20, 2)]).toString('base64');
  it('members upload and read (original and thumbnail); another workshop cannot; items and logos take only own files', async () => {
    const a = await signUp('vlasnik.slike@radionica.rs');
    const b = await signUp('strani.slike@radionica.rs');
    const org = (await call('POST', '/organizations', { name: 'Slike A' }, a.accessToken)).body.id as string;
    const orgB = (await call('POST', '/organizations', { name: 'Slike B' }, b.accessToken)).body.id as string;

    const up = await call('POST', `/organizations/${org}/files`, { data: png, thumb: webp }, a.accessToken);
    expect(up.status).toBe(201);
    expect(up.body).toMatchObject({ type: 'image/png', size: 48 });
    for (const bad of [{ data: Buffer.from('<svg/>').toString('base64') }, { data: png, thumb: 'nije' }, {}])
      expect((await call('POST', `/organizations/${org}/files`, bad, a.accessToken)).body).toEqual({ error: 'bad_image' });
    expect((await call('POST', `/organizations/${org}/files`, { data: png }, b.accessToken)).body).toEqual({ error: 'not_found' });

    const get = async (q: string, t: string) => { const r = await fetch(`${base}/files/${up.body.id}${q}`, { headers: { Authorization: `Bearer ${t}` } }); return { status: r.status, type: r.headers.get('content-type'), body: Buffer.from(await r.arrayBuffer()).toString('base64') }; };
    expect(await get('', a.accessToken)).toEqual({ status: 200, type: 'image/png', body: png });
    expect(await get('?thumb=1', a.accessToken)).toMatchObject({ type: 'image/webp', body: webp });
    expect((await get('', b.accessToken)).status).toBe(404);

    const other = (await call('POST', `/organizations/${orgB}/files`, { data: png }, b.accessToken)).body.id as string;
    const item = { category: 'hardware', name: 'Šarka', unit: 'kom', price: 100 };
    expect((await call('POST', `/organizations/${org}/catalog`, { ...item, images: [other] }, a.accessToken)).body).toEqual({ error: 'invalid_images' });
    const it1 = await call('POST', `/organizations/${org}/catalog`, { ...item, images: [up.body.id, up.body.id] }, a.accessToken);
    expect(it1.body.images).toEqual([up.body.id]);
    expect((await call('PUT', `/catalog/${it1.body.id}`, { images: [other] }, a.accessToken)).body).toEqual({ error: 'invalid_images' });
    expect((await call('POST', `/organizations/${org}/suppliers`, { name: 'S', logo: other }, a.accessToken)).body).toEqual({ error: 'invalid_images' });
    expect((await call('POST', `/organizations/${org}/suppliers`, { name: 'S', logo: up.body.id }, a.accessToken)).body.logo).toBe(up.body.id);

    // A user's own files (no workshop): only they read them.
    const mine = await call('POST', '/me/files', { data: png }, b.accessToken);
    expect(mine.status).toBe(201);
    expect((await get('', a.accessToken)).status).toBe(200);
    const getAs = async (id: string, t: string) => (await fetch(`${base}/files/${id}`, { headers: { Authorization: `Bearer ${t}` } })).status;
    expect(await getAs(mine.body.id, b.accessToken)).toBe(200);
    expect(await getAs(mine.body.id, a.accessToken)).toBe(404);

    // Import: ids from the ZIP upload are kept, a foreign id is a row error, a bare logo file name is dropped.
    const r = await call('POST', `/organizations/${org}/import`, { section: 'okov', apply: true, rows: [
      { line: 2, data: { ...item, name: 'Šarka S1', code: 'S1', sub: 'sarka', images: [up.body.id] } }, { line: 3, data: { ...item, name: 'Šarka S2', code: 'S2', sub: 'sarka', images: [other] } }] }, a.accessToken);
    expect(r.body.rows.map((x: { status: string; error?: string }) => x.error ?? x.status)).toEqual(['new', 'invalid_images']);
    const d = await call('POST', `/organizations/${org}/import`, { section: 'dobavljaci', apply: true, rows: [{ line: 2, data: { name: 'Logo D', logo: 'logo.png' } }] }, a.accessToken);
    expect(d.body.counts.new).toBe(1);
  });
});
