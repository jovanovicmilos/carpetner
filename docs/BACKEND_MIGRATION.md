# Backend migration — everything on the server, nothing in the browser

Status: **steps 1–7, 9 and 11 done (2026-12-01)**; 8 and 10 wait for a design — see "Implementation" below.
is the only place user data lives. The browser keeps only what it needs while the tab is open (memory) and the
sign-in itself. Reloading, another computer or a cleared browser show exactly the same state.

## Where data lived before the migration

(Kept for the record; what is still in the browser now is listed under "Implementation".)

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

## Implementation (2026-11-30)

| Step | State | Where |
|---|---|---|
| 1 Versioned store | done | `StoreModel.version`; `PUT …/store/:key { data, base }` → 409 `{ error: 'conflict', current }` when someone wrote since; GET / list return `version`. Writes without `base` still win (texture uploads, one-time flags — one writer). `apps/api/src/workshops.ts` |
| 2 Client data layer | done | `apps/web/src/remote.ts` (replaced cloud.tsx): load on start / sign-in / workshop switch / tab back, server wins per key; push 1.5 s after a store change with `base`, 409 → GET → `merge3(last seen, mine, theirs)` → resend; keys only this browser has are sent once (unless the app's defaults); another account's leftovers dropped; keys deleted on the server removed here. `useSaveState` (saved / saving / error) + beforeunload warning. The "Zadrži sa naloga / Pošalji ove" dialog is gone. |
| 3 Settings stores | done | prices, suppliers, templates, workshop, looks, quotes: no `persist`. Old copies (`kroj-prices` …) adopted at start, removed after the first save (step 9 for these). Forms that copied a value at first render follow late server values until touched (Pravila cene, Ponuda's Marža, Biblioteka drafts). |
| 4 Projects | done (partly) | `store.ts` + `projects.ts` without `persist`; old `kroj-project` / `kroj-projects` adopted at start, removed by `sync.ts` when everything is on the account; the open project's id = preference `kroj.open`, reopened after a reload; `ProjectsGate` waits for the account's projects ("Učitavam projekte…"). **Project in the address (2026-12-01):** project screens (workshop steps, customer planner) carry `?p=<serverId>` (main.tsx `ResumeTracker`); after the projects load, `sync.ts reopen()` opens the project the address names before the `kroj.open` preference — a reload keeps this tab's project, a copied link opens it for a member. Decision: a query parameter instead of `/projekat/:serverId/...` (same effect, no change to the 81 route references, the tests and the design references). **Deferred (user 2026-12-01: "odloži deo 2"):** list-only fields (the list holds full projects in memory; at sign-in every project is fetched whole) — worth it when a workshop has hundreds of projects; needs summary fields computed on the server (the API already has an unused `progress` field and the engine). |
| 5 Files | done | `POST /organizations/:org/files` and `POST /me/files` (a customer's own; read only by them), `GET /files/:id`. `fileRefs.ts`: a picture is a data URL in the store and `file:<id>` in the server document (uploaded once per image, cached both ways; SVG / > 5 MB stay inline). Offer images (`offerImage:<project>`) and plan underlays (`underlay:<project>`.src) go through it, their stores have no `persist` (old copies adopted). Textures: memory + `texture:<key>` = `file:<id>` (older data URLs still read); IndexedDB dropped. Catalogue pictures were files from the start (docs/ADMIN_KATALOG.md). |
| 6 Prefs and drafts | done | `prefs.ts` (`usePrefs`, `getPref` / `setPref` / `usePref`) in memory; remote.ts binds it to the user's `prefs` key (server wins per key; old `kroj.*`, `kroj-posalji:*`, `kroj-chat-dock*` localStorage keys fill gaps, removed after the first save). Help, 3D view, splitter sizes, chat dock, Pošalji draft, `kroj.open` use it; `sync.ts` waits for the first load before reopening. Signed out they last as long as the tab. `AFTER_LOGIN` → `?next=` (Pošalji's "Prijavi se" link; `POST /auth/link { next }` puts it into the e-mail link, site paths only). shortcut: Google sign-in loses `next`. |
| 7 Session cookie | done | Refresh token = httpOnly cookie `kroj_refresh` (SameSite=Strict, Path=/api/v1/auth, Secure when the site is https), set by every sign-in route and `/auth/token`; never in a body. `/auth/token` reads the cookie and returns `{ user, accessToken }`; a refused token does not clear the cookie (another tab may have just rotated it; the web retries once after 400 ms). `/auth/logout` needs no valid access token: drops the cookie's refresh token and the sent access token, clears the cookie. Web: `useSession` in memory, `restoreSession()` before the app draws (main.tsx), then sync / remote start. No CORS change: the web calls `/api/v1` on its own origin (Vite proxy locally). |
| 8 Signed-out bar | open | signed out works as an in-memory demo; the "Prijavi se da sačuvaš" bar is not drawn yet (needs a design) |
| 9 Move old browser data | done for steps 3–5 stores and projects | prefs / session not needed (6 / 7 replace them) |
| 10 Errors / offline UI | open | `useSaveState` exists; the header indicator needs a design |
| 11 Guard + cleanup | done (2026-12-01) | e2e `cloud.spec` guard: after a signed-in session of use no `kroj` key in localStorage / sessionStorage / IndexedDB. `kroj-cloud` (owner + known keys) is memory only, the old key removed with the other legacy copies; `kroj-plan` is memory only (signed in = the workshop's grants, signed out = this tab's trial), an old copy is taken once and removed (the visual tests still seed a trial day that way). No `persist` left in the web app. |

What is still in the browser: only the httpOnly refresh cookie. Everything else is in memory and on the server; the step 9 code that reads old copies stays for a few releases.

Tests: api `versions` (stale base, create race, legacy write, /me), pictures (/me/files owner-only); e2e `cloud.spec.ts` (old copies sent and removed, account wins, old preference keys fill gaps and leave the browser, underlay is a file on the server, project reopens after a reload, signed-out reload starts again), `catalog.spec.ts` (catalogue against the API).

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
