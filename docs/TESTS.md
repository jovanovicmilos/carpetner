# Tests — what they check and how to run them

One command runs everything (about 40 s): **`pnpm test:all`** from the repo root. The dev server is started by Playwright when
none is running on 5173 (an open `pnpm -F web dev` is reused). System Chrome is used, as for the visual check.

| Suite | Command | What it checks |
|---|---|---|
| Engine (Vitest) | `pnpm -F engine test` | Construction rules and the example kitchen: parts, sizes, edging, hardware, drawers / slides, screws and holes, corner units, hood, part lines changed by hand, 3D model boxes (hinges, plinth, obstacles), quote, supplier comparison, DXF. |
| Functional (Playwright, `apps/web/e2e/`) | `pnpm -F web test:e2e` | The app in a real browser with the example kitchen: clicks, dialogs, 3D framing — see the list below. |
| Visual (Playwright, `apps/web/visual/`) | `pnpm -F web test:visual` | Screens against the design references in `design/screens/` (layout / colours). |

Run one file or one test: `pnpm -F web test:e2e e2e/element.spec.ts`, `pnpm -F web test:e2e -g "undo"`.

## Functional tests (`apps/web/e2e/`)
- **element.spec.ts** — Element page: 3D centred and still centred after orbiting (own axis; reads the WebGL picture back, `drawnBox`), Rasklopi / Sklopi / Otvori, cut-list line ↔ boards, right-column accordion (cut list first, all open, folds), splitter (drag, remembered, double click), Otvori u konfiguratoru (not for the dishwasher front), shared plinth note.
- **prostor.spec.ts** — Novi prazan prostor dialog (Otkaži / Da) and the visible Poništi, Učitaj primer asks first, Esc cancels placing, double click → Konfigurator and back to Prostor, library hover → 3D card.
- **tlocrt.spec.ts** — Nacrti Prezentacija · odozgo = Realni plan with Kote (Kote switch hides them; the technical drawing stays for DXF / SVG; Kombinovano keeps the technical sheet); the PDF offer with the plan picture downloads (fails when the standalone SVG lacks its namespace).
- **alerts.spec.ts** — the Ponuda "Nema cene" warning is one line with its Katalog i cene link inside (AlertDescription is a grid: text with inline elements goes in a `<p>`).
- **ponuda.spec.ts** — an offer that reached the customer: notice on every screen (workshop, amount), Otvori ponudu → Ponude (hidden there), × hides it. Needs the local API.
- **scene3d.spec.ts** — Realni 3D draws on demand: once settled, 1 s without WebGL draw calls; orbiting draws again. Rasklopi animates the first time too (150 ms in ≠ end).
- **cloud.spec.ts** — the account is the home of the data (docs/BACKEND_MIGRATION.md): settings, templates, plan underlay and preferences from a browser's old copies go to the account and the copies are removed; a fresh browser gets them (checked on the screen and on the server); the account wins over a browser's other old copy; preferences live in memory (the help switch shows the account's choice; old preference keys fill gaps and leave the browser); the underlay image is a file (`file:<id>`) with the same bytes; projects: old copy sent and removed, the open project comes back after a reload; signed out a reload starts again; the session is an httpOnly cookie (survives a reload, no token readable by the page, Odjava clears it); **guard (step 11)**: after a signed-in session of use (old copies incl. `kroj-cloud` / `kroj-plan`, preferences, several pages) no `kroj` key is left in localStorage, sessionStorage or IndexedDB. Needs the local API on :3100 + MongoDB (skipped without it), started with `RATE_LIMIT=off`; makes fresh accounts each run.
- **uvoz.spec.ts** — Uvezi prostor (DXF, skener) on fixtures/rooms: 08 wall table (length, angle, flatness), footer counts, Ispravi zidove drops the flatness; a wall layer set to Ne uvozi leaves no walls (Učitaj off); 07 column → obstacle, loading asks when units would go, replaces the room, Poništi brings it back; after loading 08 (scaled to the example's wall A by the check measure) the numbered places are on the plan, the panel changes a solution, Provera → Montaža shows it and its material, Montažni list (PDF) downloads a PDF (`PDF_OUT=file.pdf` keeps a copy to look at), the ×20 toggle.
- **konfigurator.spec.ts** — undo / redo (buttons, Ctrl+Z / Ctrl+Shift+Z), a cut-list line changed by hand (count, delete, note, saved, on the Element page, Vrati kako je bilo), resizable side panels, 3D tab centred and orbiting its own axis.
- **screens.spec.ts** — wall view installation pick ↔ row, Poređenje missing-price warning at the top, 3D Izgled added decor swatch with the + kept.

`e2e/util.ts`: `open(page, path, project?, localStorage?)` loads the example kitchen (or a changed copy; the app takes an old `kroj-project` copy in at start) and opens a page; `go(page, path)` navigates inside the app without a reload (signed out the project lives only in the tab);
`drawnBox` / `orbit` measure and turn the 3D view.

## Rule
A new feature or a fixed bug gets an e2e test (or an engine test when it is a rule) in the same step, so `pnpm test:all` keeps
covering what exists. `apps/web/visual/tmp-*.spec.ts` are local, git-excluded screenshot helpers (`OUT=dir`); the normal runs skip them.

- `apps/web/e2e/catalog.spec.ts` — Katalog i cene against the local API: imported templates in the palette, missing-default warning, chips, search, inline table price saved, bulk archive and restore of a default item from Arhivirano in Paleta (badges must not cover the checkbox); item sheet (add with a picture, default role, discard, delete + Poništi); import dialog (template, file, mapping, check, apply, undo the whole import); Dobavljači (cards, sheet, edit, add, delete, import their price list); Pravila cene (validation, saved settings); Obračun uses the catalogue default; step 5 move of the old price list (once, then catalogue only); step 5b board looks moved + Biblioteka note, Poređenje from catalogue suppliers; signed-out note; 3D from the catalogue (one swatch per decor across two suppliers, supplier tooltip, front choice, project-wide Korpus → Ponuda 5.796, worktop per metre → Ponuda, Poređenje missing decor); empty catalogue lines; Element Korpus / Poleđina from the catalogue → Ponuda. Start the local API with `RATE_LIMIT=off`. Helpers for fresh accounts: `e2e/api.ts` (`browserWith` signs each browser in with its own refresh cookie — browsers never share one, it rotates). Signed out, preferences (splitter sizes) last as long as the tab: tests check them with in-app navigation (`go()`), not a reload.
