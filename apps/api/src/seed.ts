// Seed: wipes the database in MONGO_URL and fills it with a small working set (docs/LOCAL_SETUP.md).
// Everything goes through the real API in-process (same validation as the app): `pnpm -F api seed`.
//   Radionica  stolar@kroj.test / lozinka123 — "Stolarija Demo", Beograd (in the directory), catalogue from fixtures/import,
//              + real suppliers Kastor (Jagodina) and Pinoles with some of their products and pictures (fixtures/seed),
//              project "Kuhinja Petrović" (fixtures/kuhinja-petrovic.json)
//   Kupac      kupac@kroj.test / lozinka123 — own kitchen, sent to Stolarija Demo as a new request (Upiti)
import { existsSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { autoMap, fromDataModel, parseCsv, rowsToRecords, type DataModelProject, type ImportSection } from 'engine';
import { createApp } from './app';
import { sign } from './auth';

const url = process.env.MONGO_URL ?? 'mongodb://127.0.0.1:27017/kroj';
// Wiping a shared or production database by accident is the one thing this script must not do.
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url) && process.env.SEED_ALLOW_REMOTE !== '1')
  throw new Error(`Refusing to wipe a non-local database (${url.replace(/\/\/[^@]*@/, '//***@')}). Set SEED_ALLOW_REMOTE=1 if you mean it.`);
if (!process.env.SECRET || process.env.SECRET === 'change-me') throw new Error('Set SECRET in apps/api/.env (see .env.example)');

const PASSWORD = 'lozinka123';
const fixture = (p: string) => readFileSync(new URL(`../../../fixtures/${p}`, import.meta.url), 'utf8');

await mongoose.connect(url);
await mongoose.connection.dropDatabase();
await mongoose.syncIndexes(); // unique indexes (e-mail…) before the first insert
const server = createApp({ rateLimit: false }).listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;

async function call<T = any>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const out = r.status === 204 ? null : await r.json();
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(out)}`);
  return out;
}
/** Registers and confirms the e-mail (the token the e-mail link would carry) → access token. */
async function account(email: string, name: string, workshop?: string) {
  const { user } = await call('POST', '/auth/register', { email, name, password: PASSWORD, workshop });
  return (await call<{ accessToken: string }>('POST', '/auth/verify', { token: sign(user._id, 'verify', 600) })).accessToken;
}

try {
  const example = fromDataModel(JSON.parse(fixture('kuhinja-petrovic.json')).project as DataModelProject);

  // Workshop
  const shop = await account('stolar@kroj.test', 'Marko Stolar', 'Stolarija Demo');
  const [{ id: org }] = await call<{ id: string }[]>('GET', '/organizations', undefined, shop);
  await call('PUT', `/organizations/${org}/profile`, {
    name: 'Stolarija Demo', city: 'Beograd', about: 'Kuhinje i plakari po meri, iverica i MDF. Demo radionica iz seed podataka.',
    services: ['m', 'mo', 'd', 'e'], km: 40, leadFrom: 3, leadTo: 5, open: true,
  }, shop);
  // Suppliers first: the supplier price list (cenovnik) and the items point at them by name.
  async function load(dir: string, sections: [ImportSection, string][]) {
    for (const [section, file] of sections) {
      const t = parseCsv(fixture(`${dir}/${file}.csv`));
      const rows = rowsToRecords(section, t, autoMap(section, t[0]));
      // Pictures named in `slika` / `logo` are uploaded first, as the import dialog does with its ZIP.
      for (const r of rows) {
        const name = String((r.data?.attrs as Record<string, unknown> | undefined)?.slika ?? r.data?.logo ?? '');
        const path = new URL(`../../../fixtures/${dir}/slike/${name}`, import.meta.url);
        if (!name || !r.data || !existsSync(path)) continue;
        const { id } = await call<{ id: string }>('POST', `/organizations/${org}/files`, { data: readFileSync(path).toString('base64') }, shop);
        if (section === 'dobavljaci') r.data.logo = id; else r.data.images = [id];
      }
      const res = await call('POST', `/organizations/${org}/import`, { section, apply: true, rows }, shop);
      if (res.counts?.error) throw new Error(`import ${dir}/${file}: ${JSON.stringify(res.rows.filter((x: any) => x.status === 'error'))}`);
    }
  }
  await load('import', [['dobavljaci', 'dobavljaci'], ['ploce', 'ploce'], ['kant', 'kant'], ['okov', 'okov'],
    ['repro', 'repro'], ['aparati', 'aparati'], ['usluge', 'usluge'], ['cenovnik', 'cenovnik-dobavljaca']]);
  await load('seed', [['dobavljaci', 'dobavljaci'], ['ploce', 'ploce'], ['kant', 'kant'], ['okov', 'okov'], ['repro', 'repro']]);
  await call('POST', `/organizations/${org}/projects`, { name: example.name, customer: example.customer, status: 'active', data: example }, shop);

  // Customer with a kitchen sent to the workshop
  const kupac = await account('kupac@kroj.test', 'Ana Kupac');
  // Real customers come from the sign-in link (kind 'customer', no password); this one keeps a password for local sign-in.
  await mongoose.connection.collection('users').updateOne({ email: 'kupac@kroj.test' }, { $set: { kind: 'customer' } });
  const kitchen = { ...example, id: 'seed-kupac-kuhinja', name: 'Moja kuhinja', customer: 'Ana Kupac' };
  const p = await call<{ id: string }>('POST', '/me/projects', { name: kitchen.name, customer: kitchen.customer, data: kitchen }, kupac);
  await call('POST', '/me/requests', { projectId: p.id, workshops: [org], message: 'Dobar dan, zanima me cena za ovu kuhinju. Mere sam uneo sam.' }, kupac);

  console.log(`Seeded ${mongoose.connection.name}:\n  Radionica  stolar@kroj.test / ${PASSWORD}  (Stolarija Demo)\n  Kupac      kupac@kroj.test / ${PASSWORD}`);
} finally {
  server.close();
  await mongoose.disconnect();
}
