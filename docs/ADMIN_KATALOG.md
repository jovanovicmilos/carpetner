# Admin: catalogue, prices and suppliers — one pattern for everything

Status: spec 2026-11-30; design boards delivered (bf55084); server steps 2a (catalog.ts: CRUD, suppliers, price history) 2b (import: engine catalogImport.ts + POST /organizations/:org/import) and 2c (pictures: POST /organizations/:org/files, GET /files/:id; thumbnails made in the browser) 3 (engine catalog.ts: buildPriceList, catalogFromPriceList) and 4 (web: CatalogPage, CatalogItemSheet, CatalogImportDialog, CatalogSuppliers, CatalogRules; Obračun via useEffectivePrices) 5a (old price list moved in once per workshop, Cenovnik retired) and 5b (board 3D looks and Poređenje from the catalogue) done — the task is complete; (user: "Cenovnik, Materijali i cene i Dobavljači u adminu mora se
kompletno promeniti … svaka operacija CRUD … uniformisano … kad se dodaje materijal da može da se doda i slika …
kao paleta … kao modal za novi materijal u 3D prikazu … uvoz, ali da se vidi patern kako treba da izgleda taj CSV").
Order of work: §9. Import templates: `fixtures/import/*.csv`.

## 1. What is wrong today

Three places, three different ways of working:

| Today | Where | Problem |
|---|---|---|
| Cenovnik | `/admin/cenovnik`, `PriceListPage.tsx` | tabs with **fixed** price keys from the engine (`PriceList`: `hingeSet`, `drawerKit`, `leg` …). The workshop cannot add an item, pick which hinge it uses, or see a picture. Sheets in a table, own materials as a side form. |
| Materijali i katalog | `/admin/biblioteka`, `LibraryPage.tsx` | materials with a 3D look, handles, appliances, element catalogue: each tab built differently; prices are elsewhere. |
| Dobavljači | `/poredjenje`, `Compare.tsx` | a comparison page with an "Excel/CSV" button and no description of the file; suppliers are not a list you can manage. |

The good example the user pointed at: **DecorPicker** in `Scene3D.tsx` (the "Više dekora" dialog of the 3D view):
search on top, a grid of swatches grouped by maker and kind, each card = picture + name + code, the chosen one marked.
That look becomes the list view of every catalogue section.

## 2. Information architecture

One admin area **Katalog i cene**, left menu (same in the Radionica menu of `AppShell`):

| Section | Contains | Card picture |
|---|---|---|
| **Ploče** | iverica, MDF, HDF, fronte (dekor ploče), radne ploče, leđa | decor scan / colour swatch |
| **Kant** | ABS / PVC kant per decor and thickness (0,8 · 1 · 2 mm), width | swatch of the matching decor |
| **Okov** | šarke, vođice i klizači, nogice, ručke, mehanizmi (kip, potiskivač), vešaljke, nosači polica, sokla + klipse, alu profili | product photo |
| **Repro materijal** | tiplovi, konfirmati, šrafovi (holšraf 50 …), silikon, lepak, zidna lajsna, maska, alu podloga za sudoperu | product photo |
| **Aparati** | rerna, ploča, frižider, MSP, aspirator … (dimensions, 3D model, niche) | photo / 3D thumbnail |
| **Usluge i rad** | sečenje (po m), kantovanje (po m), CNC, izrada po elementu, montaža (po danu), prevoz | icon |
| **Dobavljači** | pilane, prodavci okova, ploča | logo |
| **Pravila cene** | marža, PDV, otpad %, zaokruživanje ploča, "kada se cena promeni" | — (a settings form, not a list) |

The element catalogue ("Katalog elemenata") stays in Biblioteka but uses the same list / detail pattern.

## 3. The one pattern (every section the same)

### 3.1 List page
- **Header:** title + count, one line of help (`Tip`), on the right: `Uvezi` (outline), `Izvezi` (outline, menu CSV / XLSX), **`+ Dodaj`** (default).
- **Toolbar:** search (name, code, maker, supplier); filter chips per section (e.g. Okov: Šarke · Vođice · Nogice · Ručke · …; everywhere: *Bez cene* · *Bez slike* · *Arhivirano*); maker / supplier Select; sort Select (Naziv · Cena · Poslednje menjano); view toggle **Paleta | Tabela**.
- **Paleta view (default):** grid `minmax(168px, 1fr)`, grouped by sub-category (headers like "EGGER · Drvo", "Šarke"). Card: picture 4:3 (or swatch), name (2 lines max), code + maker in mono small, price with unit ("1.240,00 / kom"), supplier chip, badges *Podrazumevano* (the one the engine uses for its role) / *Bez cene* (warn) / *Arhivirano*. Click = detail. Checkbox appears on hover for bulk select. Badges sit top right, **never over the checkbox** (they start right of it and wrap to a second line; fix 2026-12-02 — Podrazumevano + Arhivirano were wider than the card and blocked selecting an archived default item).
- **Tabela view:** same data as columns, price editable inline (Enter saves, Esc cancels), sticky header, sortable columns.
- **Bulk bar** (when ≥ 1 selected, fixed at the bottom): "N izabrano · Promeni cenu ±% · Dodeli dobavljača · Arhiviraj · Obriši · ×". Under the *Arhivirano* chip „Arhiviraj“ becomes **„Vrati iz arhive“**.
- **Restore from the archive (how):** chip *Arhivirano* → select the items (Paleta: hover the card, checkbox top left; Tabela: first column) → bulk bar „Vrati iz arhive“. Right after archiving also the toast „Poništi“. An archived item keeps its role and *Podrazumevano*, but the engine ignores it until it is restored (`buildPriceList` skips archived).
- **Empty state:** picture + "Još nema okova. Dodaj prvi ili uvezi cenovnik" + both buttons + "Preuzmi šablon CSV".

### 3.2 Detail = add / edit (one component, `CatalogItemSheet`)
shadcn **Sheet** from the right (560 px; full screen on phone). The same sheet adds and edits; title "Novi artikal · Okov" / name of the item.
- **Left / top: pictures.** Drop zone + "Izaberi sliku" + paste (Ctrl+V) + "Sa adrese (URL)". Several pictures, first = main, drag to reorder, × removes. Square crop preview, the card shows exactly this. Boards: the decor scan plus **Veličina slike u mm** (for 3D repeat) and **Površina** (mat / polumat / sjaj) — today's `MaterialLook` moves here. License Select for scans (today's `LICENSES`).
- **Form sections** (shadcn Field / Input / Select / Textarea, labels above, mm with unit suffix):
  1. *Osnovno*: naziv*, šifra (dobavljača / proizvođača), proizvođač, kategorija + podkategorija*, jedinica* (kom · par · komplet · m · m² · ploča · kg · paušal).
  2. *Mere i svojstva*: fields of the category (§4).
  3. *Cena*: **cena po jedinici*** (RSD, stored in para), PDV uključen / bez; *cene kod dobavljača* = small table (dobavljač, njegova šifra, cena, datum) + "+ Dodaj cenu dobavljača"; the price used = the one marked "koristi" (default: the cheapest).
  4. *Upotreba*: **Uloga u konstrukciji** (Select of engine roles, §5) + "Podrazumevano za ovu ulogu" switch; where it is used ("u 3 projekta, 12 elemenata" link).
  5. *Napomena* (internal).
- **Footer:** left `Obriši` (destructive ghost) — if used in projects: dialog "Koristi se u 3 projekta. Arhiviraj umesto brisanja?" [Arhiviraj] [Ipak obriši]; `Dupliraj`; right `Otkaži`, **`Sačuvaj`** (disabled until valid, errors under the fields). Unsaved changes on close → "Odbaci izmene?".
- After save / delete: toast with **Poništi** (5 s).

### 3.3 CRUD everywhere
Create (+ Dodaj, Dupliraj, Uvezi), Read (list, search, detail), Update (sheet, inline price, bulk), Delete (single, bulk; archive when in use; restore from *Arhivirano*). The same four for Dobavljači and for the element catalogue. **Gap (2026-12-02):** Dobavljači has no *Arhivirano* filter yet — an archived supplier comes back only with „Poništi“ right after archiving; offered to the user, needs a design prompt first.

## 4. Fields per category (besides §3.2 Osnovno / Cena)

| Category | Fields |
|---|---|
| Ploča (iverica / MDF / HDF / fronta) | vrsta*, debljina mm*, format ploče D × Š mm*, dekor (proizvođač + šifra + naziv), površina, smer šare (da / ne), boja (hex, auto from picture), cena po ploči i / ili po m² |
| Radna ploča | debljina*, dubina*, dužina komada*, dekor, ivica (ravna / zaobljena), cena po komadu ili po m |
| Kant | debljina mm* (0,8 · 1 · 2), širina mm* (22 · 43 …), materijal (ABS / PVC / melamin), dekor (veza na ploču), cena po m |
| Šarka | ugao otvaranja, tip (na rub / polunaleganje / unutra), usporivač (da / ne), za debljinu fronte, cena po kompletu (šarka + pločica) |
| Vođice / klizači | tip (kuglični / skriveni / tandem), dužina mm*, nosivost kg, potpuno izvlačenje, soft close / push, cena po paru |
| Nogica | visina mm*, hod podešavanja mm (veza na `legAdjust` u NERAVNI_ZIDOVI), cena po kom |
| Ručka | razmak rupa mm (96 · 128 · 160 …), dužina mm, boja / završna obrada, cena po kom |
| Mehanizam / potiskivač / vešaljka / nosač police | tip, za težinu / širinu, cena |
| Sokla / alu profil / zidna lajsna / maska | visina ili profil, dužina šipke mm (za zaokruživanje: 3000), cena po m |
| Repro | pakovanje (kom u kutiji), cena po pakovanju ili kom |
| Aparat | vrsta*, Š × V × D mm*, niša Š × V × D, ugradni / samostojeći, 3D model (fajl), cena (opciono) |
| Usluga | jedinica (m reza, m kanta, element, dan, km), cena |
| Dobavljač | naziv*, PIB, adresa, kontakt osoba, telefon, e-pošta (za upite i porudžbine), rok isporuke dana, dostava (cena / besplatno od), kategorije koje prodaje, logo |

`*` required. Unknown extra columns from an import go into `attrs` and are shown read-only.

## 5. Engine: from fixed keys to roles

The engine keeps `PriceList` as its input (pure, deterministic), but the web **builds it from the catalogue**:
every key of `PriceList` is a **role**; the catalogue item marked *Podrazumevano* for a role gives its price.

| Role (engine key) | Category | Unit |
|---|---|---|
| `sheets[materialId]` | Ploče (each board item = one material id) | ploča |
| `worktopPiece` | Radne ploče (fallback when the chosen decor has no item) | komad |
| `worktopDecors[boardId]` (2026-12-02, no role: built from every `radna-ploca` item) | Radne ploče | m or komad |
| `edgingPerM["0.8" / "2"]` | Kant by thickness | m |
| `cuttingPerM` | Usluge: sečenje | m |
| `hingeSet`, `hinge170Set`, `hingeFold`, `drawerKit`, `leg`, `plinthClip`, `handle`, `hanger`, `shelfPin`, `pusher`, `liftKit`, `glassFrame`, `sinkPad` | Okov / Repro | kom / par / komplet |
| `plinthPerM`, `wallStripPerM`, `profilePerM` | Sokla, zidna lajsna, alu profil | m |
| `fastenersLump`, `worktopFittingsLump` | Repro (paušal) | paušal |
| `perElement`, `installDay` | Usluge i rad | element / dan |

Missing default for a role → the role shows as a warning row on top of its section ("Nema podrazumevane šarke — obračun
računa 0") and Obračun keeps its `unpriced` warning. Later (v2): per-element choice of a specific item (e.g. a
different slide for one drawer unit) — the model allows it (`Element.hardware?: Record<role, itemId>`).

**Boards without a role (2026-12-02):** every board item is also priced by its `boardId` (`catalogData.boardPrices`): `sheets[boardId]` = price per sheet (unit ploča, or m² × l × w), so a board picked in 3D / Element / Konfigurator from the catalogue is priced without marking it Podrazumevano; a role price wins. Same decor + thickness at several suppliers = one board (default item, else cheapest per sheet); Poređenje uses each supplier's own item. Details: docs/3D.md „Boards from the workshop catalogue“.

Migration: the current `PriceSettings` (prices, own materials, supplier names) and `MaterialLook`s are converted once
into catalogue items, one per key / material, marked *Podrazumevano*, with the example names from `PriceListPage`.

## 6. Import / export (the template is always visible)

`Uvezi` opens a dialog with 4 steps (Stepper on top):

1. **Šta uvoziš** — section (Ploče, Kant, Okov, Repro, Aparati, Usluge, Dobavljači, Cenovnik dobavljača). Below it, always visible: **the template table** for that section — columns (name, required, format, example), 3 example rows rendered as a table, the rules in 4 bullets (UTF-8; separator `;` or `,` detected; decimal comma or point; price in RSD, e.g. `1240,00`), and buttons **Preuzmi šablon CSV** / **Preuzmi šablon Excel** (the files in `fixtures/import/`, served from `apps/web/public/templates/`).
2. **Fajl** — drop CSV / XLSX (first sheet) + optional **ZIP sa slikama** (column `slika` = file name in the ZIP, or an https URL).
3. **Kolone** — automatic mapping by header (Serbian and English names, case / diacritics ignored); each column a Select (`— ne uvozi —` possible); preview of the first 5 rows under the mapping.
4. **Provera** — every row: **Novo** / **Izmena** (matched by `sifra`, else by `naziv` + `proizvodjac`) with old → new price / **Greška** (red, reason: "debljina nije broj", "nedostaje jedinica"). Counters on top, filter by status, "Uvezi samo ispravne". Option: "Artikle kojih nema u fajlu: ostavi / arhiviraj". Apply → toast "Uvezeno 124, izmenjeno 37, preskočeno 3" + Poništi (the whole import is one undo).

`Izvezi` writes the same columns (so export → edit in Excel → import is a round trip).

Supplier price lists (`cenovnik-dobavljaca.csv`): rows match catalogue items by the supplier's code or our code and
only set the supplier price + date; unknown rows are offered as new items.

Templates (columns in this order; `*` required):

- `ploce.csv`: sifra*, naziv*, proizvodjac, vrsta* (iverica / mdf / hdf / fronta / radna-ploca / poledjina; old files: ledja), debljina_mm*, duzina_mm*, sirina_mm*, dekor_sifra, povrsina, sara (da/ne), boja_hex, jedinica*, cena_rsd*, dobavljac, slika
- `kant.csv`: sifra*, naziv*, proizvodjac, debljina_mm*, sirina_mm*, materijal, dekor_sifra, jedinica* (m), cena_rsd*, dobavljac, slika
- `okov.csv`: sifra*, naziv*, proizvodjac, podkategorija* (sarka / vodjica / nogica / rucka / mehanizam / vesaljka / nosac-police / sokla / profil), uloga (role key, §5), svojstva (`kljuc=vrednost` parovi odvojeni `|`, npr. `duzina_mm=500|nosivost_kg=30|soft_close=da`), jedinica*, cena_rsd*, dobavljac, slika
- `repro.csv`: sifra*, naziv*, proizvodjac, podkategorija*, pakovanje_kom, jedinica*, cena_rsd*, dobavljac, slika
- `aparati.csv`: sifra, naziv*, proizvodjac, vrsta*, sirina_mm*, visina_mm*, dubina_mm*, nisa_sirina_mm, nisa_visina_mm, nisa_dubina_mm, ugradni (da/ne), cena_rsd, slika
- `usluge.csv`: sifra*, naziv*, uloga, jedinica*, cena_rsd*
- `dobavljaci.csv`: naziv*, pib, adresa, mesto, kontakt, telefon, email, rok_dana, dostava_rsd, besplatna_dostava_od_rsd, kategorije, logo
- `cenovnik-dobavljaca.csv`: dobavljac*, sifra_dobavljaca, nasa_sifra, naziv, jedinica, cena_rsd*, vazi_od (YYYY-MM-DD)

## 7. Pictures

- PNG / JPG / WebP, up to 5 MB each; the server keeps the original (≤ 2000 px long side) + a 400 px thumbnail (WebP). `FileModel` today; object storage later (same shortcut as photos, see the DB task).
- Boards: picture = decor scan (repeats in 3D at the given mm size). Without a picture: colour swatch from `boja_hex`, woods get the generated grain (as today).
- **Same frame for every picture (user 2026-12-02: "jedna slika iverice veća, jedna manja, nesrazmerno"; reference `KatalogPloceSlike`).** Supplier pictures come portrait (533 × 800), square (800 × 800) or with white margins. Everywhere a catalogue picture is shown small — Paleta card, Tabela row, the 3D swatches, Konfigurator / Element pickers — it sits in a fixed box and is cut from the centre, never stretched and never changing the card's height:
  - Paleta card: box `relative aspect-[4/3] overflow-hidden`, picture `absolute inset-0 size-full object-cover object-center` (an `<img>` inside an aspect-ratio box without `absolute` + `overflow-hidden` lets a portrait picture make the box taller — the bug the user saw). Cards in a grid row keep one height (`items-stretch`, title clamped to 2 lines with a fixed min height).
  - Tabela row 48 × 36, 3D swatch 36 × 36 / 38 × 38: same `object-cover`, centre.
  - Thumbnail made in the browser on upload: centre crop to **4 : 3, 480 × 360 WebP** for boards (Ploče) — square 400 for okov / repro / aparati (product on white: `object-contain` on white instead of cover, so the product is never cut). The original (≤ 2000 px) stays and opens large in the item sheet.
  - Pictures imported before this rule: regenerate the thumbnails once (migration / seed re-run). **Not done yet:** `pnpm seed` uploads originals without a thumbnail, so `?thumb=1` serves the original; the CSS crop gives the same look, only heavier.
  - **Done 2026-12-02:** `CatalogPage` `Picture` (boards `object-cover`, others `object-contain` on white; Paleta box `overflow-hidden`, title `min-h-[35px]`), `imagePrep.prepare(file, board)` makes the 4:3 480 × 360 thumbnail (item sheet: category board; import ZIP: section Ploče).
- Okov / repro / aparati: product photo on white; without one: a category icon (line icon, Kroj style), never an empty box.
- Pictures of makers (EGGER, Kronospan, Blum …): stored for the workshop's own use; the source / license field stays (today's note about myEGGER).

## 8. Data model (server; part of "everything into the database")

```ts
CatalogItem {   // one collection for all categories
  organizationId; category: 'board' | 'edge' | 'hardware' | 'consumable' | 'appliance' | 'service';
  sub?: string; code?: string; name: string; maker?: string; unit: Unit;
  attrs: Record<string, string | number | boolean>;   // fields of §4
  images: FileId[]; look?: { repeat?: {w,h}; finish; grain; license; source };   // boards
  price: number;            // para, the price used
  supplierPrices: { supplierId; code?; price; validFrom }[];
  role?: string; isDefault?: boolean;  // §5
  archived?: boolean; updatedAt;
}
Supplier { organizationId; name; pib?; address?; contact?; phone?; email?; leadDays?; delivery?; freeFrom?; categories: string[]; logo?: FileId; archived? }
PriceChange { organizationId; itemId; old; new; at; by; source: 'rucno' | 'uvoz' | 'masovno' }   // history + "kada se cena promeni"
PriceRules { organizationId; marginPct; vatPct; wastePct; rounding }   // was in PriceSettings
```
Routes: `GET/POST /organizations/:id/catalog`, `GET/PUT/DELETE /catalog/:itemId`, `POST /organizations/:id/catalog/import` (dry-run → result rows; apply with the same file id), `GET …/catalog/export?category=&format=csv|xlsx`, same for `suppliers`. All through the membership check (`workshops.ts`); designer may edit prices, only owner deletes (decide with the user, default as written).

## 9. Order of work

1. **Design (claude.ai canvas, next design session):** one reference board per state — `Katalog` (Okov in Paleta view with filters + bulk bar), `KatalogTabela` (same in Tabela view), `KatalogArtikal` (sheet: new hinge with a photo; and a board with decor scan), `KatalogUvoz` (step 1 with the template table visible + step 4 Provera), `Dobavljaci` (list + supplier sheet with its price list). Then retire `Cenovnik`, `Biblioteka` (materials part) and the supplier part of `Poredjenje` references.
2. Claude Code: server models + routes + import (dry-run) + tests (isolation A ↔ B, import round trip with every file in `fixtures/import/`).
3. Engine-side: `buildPriceList(catalog, rules)` → `PriceList` (pure, tested: the current `EXAMPLE_PRICES` come out of the migrated example catalogue unchanged).
4. Web: one generic `CatalogPage` (section config: columns, filters, fields, template) + `CatalogItemSheet` + `ImportDialog`; routes `/admin/katalog/:section`, `/admin/dobavljaci`; Obračun, Element page, 3D (decors) and Poređenje read from it.
5. Migration of existing browser / server data (§5) and removal of the old pages.
