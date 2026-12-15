# Local setup

What the app needs to run on a developer machine, and how to start from a clean database.

## Needs
- Node (the repo runs on Node 26) and pnpm.
- MongoDB on `127.0.0.1:27017`. It is not a system service here; start it after a reboot, e.g.
  `~/mongodb/bin/mongod --dbpath ~/mongodb-data --bind_ip 127.0.0.1 --port 27017 --fork --logpath ~/mongodb-data/mongod.log`.
- `apps/api/.env` (copy `apps/api/.env.example`): set `SECRET` to a long random string. SMTP and Google are optional —
  without SMTP the confirmation / reset e-mails are printed in the API console.

## Run
- `pnpm i` — once, and **after every pull that changes `package.json`** (2026-12-08: a pull brought `fflate` and Vite showed „Failed to resolve import "fflate"“ until `pnpm i`). A dev server started before the pull keeps old code for the API (`tsx` without watch) — stop it and run `pnpm dev` again.
- No global pnpm (MacBook 2026-12-08, nvm Node 24): `npx -y pnpm@11 …` works (the store is v11); `--config.verify-deps-before-run=false` skips the install check before scripts (pnpm 11 refuses to run when it has an ignored esbuild build script).
- Claude Code's shell has no pnpm on PATH (2026-12-15): `corepack enable --install-directory /tmp/pnpmbin pnpm`, then prefix commands with `PATH=/tmp/pnpmbin:$PATH` (the scripts call `pnpm` again inside, so `corepack pnpm …` alone fails).
- `pnpm dev` — API (`http://localhost:3100/api/v1`, restarts on change) and web (`http://localhost:5173`, proxies `/api` to the API) together.
- `pnpm -F api dev` / `pnpm -F web dev` — one of them.
- `RATE_LIMIT=off pnpm dev` — when running e2e tests against it (they sign up many accounts from one address).

## Seed (clean start)
`pnpm seed` **wipes the database in `MONGO_URL`** and fills it through the real API (`apps/api/src/seed.ts`):

| Account | Password | What it has |
|---|---|---|
| `stolar@kroj.test` | `lozinka123` | workshop "Stolarija Demo" (Beograd, listed in the directory), catalogue + suppliers from `fixtures/import/*.csv` plus the real suppliers Kastor and Pinoles with products and pictures (`fixtures/seed/`, README there), project "Kuhinja Petrović" (`fixtures/kuhinja-petrovic.json`) |
| `kupac@kroj.test` | `lozinka123` | customer with "Moja kuhinja", sent to Stolarija Demo as a new request (Upiti) |

- The old price list moves into the catalogue on the workshop's first visit (ADMIN_KATALOG step 5), as for any workshop.
- Refuses a non-local `MONGO_URL` unless `SEED_ALLOW_REMOTE=1`. Another database: `MONGO_URL=mongodb://127.0.0.1:27017/other pnpm seed`.
- The confirmation e-mails it prints are normal (no SMTP); the accounts are already confirmed.
- Seeded on the MacBook's `kroj` DB 2026-12-08 (user asked; the old local projects were wiped).
- e2e tests (`pnpm test:all`) talk to the API on :3100, so they add their own test accounts to the same database; seed again for a clean one.
