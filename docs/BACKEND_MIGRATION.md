# Backend migration — everything on the server, nothing in the browser

Status: **in progress** — steps 1 (versioned store), 2 (remote.ts data layer) and 3 (settings in memory; old copies adopted once — step 9 for these stores) done 2026-11-30; step 4 (projects in memory, reopened from the account; routes by id and list-only fields deferred) done; next step 5. Offer images / underlays wait for step 5, the plan store for the visual tests' seeding. The catalogue (docs/ADMIN_KATALOG.md) went straight to server collections. Goal: the database (MongoDB, `apps/api`)
is the only place user data lives. The browser keeps only what it needs while the tab is open (memory) and the
sign-in itself. Reloading, another computer or a cleared browser show exactly the same state.

## Where data lives today

| Data | Browser key | Server today |
|---|---|---|
| Projects list + resume | `kroj-projects` (localStorage) | `/organizations/:org/projects`, `/me/projects` via `sync.ts` (copy, 3-way merge on 409) |
| Open project + undo | `kroj-project` | same as above (polled every 2 s) |
| Prices, suppliers, templates, workshop settings, material looks | `kroj-prices`, `kroj-suppliers`, `kroj-templates`, `kroj-workshop`, `kroj-looks` | Store `prices`, `suppliers`, … via `cloud.tsx` (copy, last write wins) |
| Issued quotes, offer images, plan underlays | `kroj-quotes`, `kroj-offer-image`, `kroj-underlay` | Store `quote:<id>`, `offerImage:<id>`, `underlay:<id>` |
| Textures | IndexedDB `kroj` | Store `texture:<key>` (data URL in a Mongo doc) |
| UI prefs (3D view, chat dock, drafts, …) | `kroj.*`, `kroj-posalji:*`, `kroj-chat-dock*`, `podešavanja prikaza` | `/me/store` `prefs` |
| Plan / grants | `kroj-plan` | workshop grants (`PUT /organizations/:org/grants`) |
| Sync bookkeeping | `kroj-cloud` | — |
| Session (tokens, user, workshops) | `kroj-session` | auth |

So most data already reaches the server, but the browser copy is still the working copy: it is read first, the server
is a mirror, and a signed-out user works only locally.

## Target

- **Server = source of truth.** Screens read from the API (cached in memory for the tab), every change is written to
  the API. No `persist(...)` in any store except the session.
- **The only thing in the browser:** the refresh token, preferably as an httpOnly cookie set by the API (then nothing
  at all in localStorage).
- **Concurrency everywhere** like projects already have: every write carries the version it started from; the server
  answers 409 when someone saved in between and the client merges (`merge3`) or asks. No last-write-wins.
- **Files are not JSON.** Textures, offer images and underlays go to file storage, the documents keep only a reference.

## Steps

Each step: API test (`apps/api/test`), e2e that clears storage and reloads, PROGRESS.md, commit + push.

1. **Versioned store (API).** `StoreModel` gets `version` (int). `PUT /store/:key` takes `{ data, base }`; wrong `base` → 409
   with the current doc. Same for `/me/store`. Tests: two writers, 409, membership A ↔ B still isolated.
2. **One client data layer** (`apps/web/src/remote.ts`): a Zustand middleware replacing `persist` — `load()` on sign-in /
   workshop switch, debounced write-through with `base`, 409 → merge (objects: `merge3`; lists by id) → resend,
   state `saving | saved | error`. Replaces the bindings and the hash fingerprints in `cloud.tsx`; `kroj-cloud` and the
   "Zadrži sa naloga / Pošalji ove" question go away (nothing local to conflict with).
3. **Settings stores on the layer:** prices, suppliers, templates, workshop, looks, quotes, plan/grants (`usePlan` reads
   the workshop's grants only). Remove their `persist`.
4. **Projects server-first.** `useProjects` = list from `GET …/projects` (list fields only, paged), no full copies;
   the open project is loaded by id from the route (`/projekat/:serverId/...`), saved through the existing
   `sync.ts` push/merge (keep the base in memory — the shortcut in `sync.ts` disappears with no local copy).
   Resume (`resume`, `ui`) is a field of the project on the server. Undo history stays in memory (per tab).
   New project (Brzi start, empty room, AI, import) = `POST` first, then open.
5. **Files.** `POST /files` (multipart, size + type checks, owner = workshop or user) → `{ id, url }`; `GET /files/:id`
   with the same membership check. Storage: GridFS first (no new service), S3-compatible later behind the same API.
   Move textures (drop IndexedDB), offer images and underlays to it; documents keep `fileId`. Reason: Mongo's 16 MB
   document limit and big JSON on every sync.
6. **Prefs and drafts.** All `kroj.*` keys, chat dock position, request drafts (`kroj-posalji:*`), `podešavanja prikaza`
   → `/me/store` `prefs` through the layer (write debounced). `AFTER_LOGIN` redirect → a `?next=` query param.
7. **Session.** Refresh token as httpOnly, SameSite cookie from `apps/api` (`/auth/refresh` reads it); access token in
   memory only; `kroj-session` removed. CORS with credentials for the web origin.
8. **Signed-out use.** Decide (open question below). Default proposal: the editor works as a demo in memory only, with a
   clear "Prijavi se da sačuvaš" bar; on sign-in the demo project is posted to the account.
9. **One-time move of existing browser data.** On the first sign-in after the release: if old keys exist, upload what the
   server does not have (projects by `clientId`, store keys missing on the server), then delete all `kroj*` keys and the
   IndexedDB. Runs once per browser; removed from the code after a few releases.
10. **Errors and offline.** Header indicator (Sačuvano / Čuva se / Nije sačuvano — pokušaj ponovo), unsent writes kept in
    memory and retried, `beforeunload` warning while something is unsent. No offline editing (no local copy) — say so
    in the UI when the API is unreachable.
11. **Guard + cleanup.** e2e test: after a full session of use, `localStorage`, `sessionStorage` and IndexedDB hold nothing
    of ours. Remove `cloud.tsx`, the `persist` imports, `kroj-cloud`. Update `DATA_MODEL.md` (MongoDB section),
    `TESTS.md`, CLAUDE.md.

Order: 1 → 2 → 3 → 4 (biggest) → 5 → 6 → 7 → 9 → 10 → 11; 8 whenever the open question is answered.

## Decisions (user, 2026-11-30: "idemo sa tvojim predlozima")

All four proposals accepted: no account = demo in memory with "Prijavi se da sačuvaš"; internet required (no offline editing);
files in GridFS first; undo in memory per tab.

## Questions that were open

- **Without an account:** demo in memory (proposal above), or sign-in required before the editor opens?
- **Offline:** fine to need the internet to work (proposal), or must the workshop work without a connection?
- **Files:** GridFS in the same Mongo for now (proposal), or straight to an S3-compatible provider (which one, where hosted)?
- **Undo after reload:** in memory per tab is enough (proposal), or must undo survive a reload (then server-side history)?

## Risks

- Every edit becomes network traffic: keep the 1.5 s debounce and send diffs later if documents grow.
- Latency on open: list endpoints must return list fields only; the open project is one GET.
- Losing the local copy removes the safety net if the API is down — needs the step 10 indicator and Mongo backups
  (hosting decision) before release.
