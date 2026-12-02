# Model podataka

Jedini zajednički primer je `fixtures/kuhinja-petrovic.json` (pravi ga `tools/make_fixture.py`). Svi ekrani u `design/screens/` prikazuju te podatke (vidi `design/screens/screens.json`, polje `data`).

## Konvencije
- Sve mere su celobrojni **milimetri**. Uglovi u stepenima. Cene u para/centima (integer).
- Koordinate plana: X desno, Y „u prostoriju" (nadole na ekranu). Unutrašnji ugao zidova A i B je (0, 0).
- **Zid** je duž njegove ose (`a` → `b`) sa debljinom. Zidovi jedne prostorije idu u krug, u smeru kazaljke na satu na ekranu (B → A → C → D), pa je unutrašnjost uvek sa leve strane hoda, tj. na strani normale `n = (−u.y, u.x)` → `side: +1`.
- **`offset`** elementa, otvora, prepreke i instalacije meri se **od unutrašnjeg lica zida na početku zida** (tačka `a`), duž zida. To je mera koju UI prikazuje kao „od početka zida". Interno, 2D editor računa po osi: `t = offset + (debljina susednog zida / 2)` ako je početak spojen sa drugim zidom.
- `height` instalacije je visina centra od poda; `height` prepreke je visina od poda do vrha (2600 = do plafona).

## Engine tipovi (TypeScript)

```ts
type Mm = number;
type Unit = 'mm' | 'cm';
type Side = 1 | -1;
type Hinge = 'L' | 'R' | 'LR' | 'down' | 'none';   // gledano spreda; 'down' = fronta aparata (MSP)

interface Project {
  id: string; name: string; customer?: string; organizationId?: string;
  unit: Unit;
  presetId: 'en1116' | 'iso3055' | 'workshop' | 'none';
  roomHeight: Mm;
  walls: Wall[];
  openings: Opening[];
  obstacles: Obstacle[];
  installations: Installation[];
  elements: Element[];
  rules: ConstructionRules;
  materials: Record<string, Material>;
  customerKind?: 'person' | 'company';   // 2026-11-30: Projekti prikazuje kupca kao naslov; nema = pogađa se (d.o.o. / a.d. / s.r. → firma), customerKindOf
  fit?: Record<string, FitSolution>;      // 2026-11-30: izbor montažera po mestu (ključ = wallFit warning key); nema = predlog
}
type FitSolution = 'silikon' | 'lajsna' | 'maska' | 'skrojiti' | 'proveri' | 'nista';

interface Point { x: Mm; y: Mm }
interface Wall { id: string; name: string; a: Point; b: Point; thickness: Mm;
  heightStart?: Mm; heightEnd?: Mm;    // kosina (potkrovlje): visina zida na početku / kraju; nema = roomHeight (2026-11-20)
  profile?: { at: Mm; dev: number }[]; // 2026-11-30, docs/NERAVNI_ZIDOVI.md: izmereno lice zida, odstupanje od prave (> 0 = ka prostoriji), 0,1 mm
  plumb?: Mm }                         // vrh zida u odnosu na dno na visini prostorije (> 0 = naginje ka prostoriji)
// Room dobija floor?: { wallId, start: Mm, end: Mm }[] — nivo poda duž zida (2026-11-30)

interface Opening {
  id: string; kind: 'window' | 'door'; wallId: string;
  offset: Mm; width: Mm; height: Mm; sill: Mm;          // vrata: sill = 0
  swing?: 'into-room' | 'out'; hinge?: 'L' | 'R';
}

type Obstacle =
  | { id: string; kind: 'radiator' | 'chimney'; wallId: string; offset: Mm; side: Side; width: Mm; depth: Mm; height: Mm }
  | { id: string; kind: 'column' | 'duct' | 'other'; x: Mm; y: Mm; width: Mm; depth: Mm; height: Mm; label?: string };

interface Installation {
  id: string; kind: 'water' | 'drain' | 'power' | 'power400' | 'gas';
  wallId: string; offset: Mm; height: Mm; side: Side; diameter?: Mm; note?: string;
}

type ElementKind = 'base' | 'sink' | 'drawer' | 'oven' | 'corner-blind' | 'appliance-front' | 'filler' | 'wall' | 'tall';

interface Element {
  id: string;                      // ujedno oznaka: D1…, F, V1…, G1… (UI: oznake se dodeljuju redom po vrsti)
  kind: ElementKind;
  wallId: string; offset: Mm; side: Side;
  width: Mm; height: Mm; depth: Mm; // korpus
  legs?: Mm;                       // donji/visoki: visina nogica = donja ivica korpusa od poda
  elevation?: Mm;                  // gornji: donja ivica od poda
  on?: string;                     // element iznad: id gornjeg na kome stoji (followStacks drži dno na njegovom vrhu)
  shelves?: number;
  doors?: 0 | 1 | 2; hinge?: Hinge;
  drawerFronts?: Mm[];             // visine fronti fioka odozgo
  blindWidth?: Mm;                 // slepi deo ugaonog
  note?: string;
  materials: { carcass: string; front: string; back?: string; drawerBottom?: string };  // drawerBottom = ploča sanduka fioke (stranice, prednja / zadnja, pod)
  templateId?: string;             // ako je napravljen iz šablona radionice
  name?: string;                   // sopstveni naziv korisnika (opciono); UI: „D2 · Sudopera · <naziv>“
  catalogKey?: string;             // stavka iz fixtures/katalog.json (npr. 'drawer600')
  front?: FrontRow[];              // redovi fronte odozgo nadole (izvor istine za fronte; drawerFronts/doors se izvode)
  interior?: { shelves: number; innerDrawers: number };
  opening?: OpeningSpec;           // prazno = Project.opening
  overrides?: PartOverride[];   // 2026-11-26: lines changed by hand — { pos: "5" (line number in the element), name, qty: pieces now (0 = deleted, may be more), note }; Part.planned = the count the rules gave
  // Project.extraParts?: { name, materialId, qty, length, width, edges: { L1, L2, W1, W2 } (band thickness, 0 = none), note? }[] — lines added by hand in Krojna lista (2026-12-02); engine pos / elementId "R1"…, note "dodato ručno"
}

type OpeningKind = 'bar' | 'knob' | 'profile' | 'push';          // 'gola' = v2
interface OpeningSpec { kind: OpeningKind; spacing?: 96 | 128 | 160 | 192 | 320; color?: 'inox' | 'black' | 'brass' | 'gold' | 'front'; profileHeight?: Mm /* 20 */ }
type FrontRowType = 'door' | 'door2' | 'drawer' | 'app' | 'glass' | 'open' | 'lift' | 'hood' | 'panel' | 'doorBlind';
interface FrontRow {
  type: FrontRowType;
  height: Mm | null;               // null = deli ostatak visine sa ostalim null redovima
  appliance?: string;              // id iz fixtures/aparati.json (app, hood, open niša)
  blindWidth?: Mm;                 // doorBlind: slepi deo ugaonog
  mechanism?: string;              // npr. 'izvlačni ugaoni'
}
// Project dobija: opening: OpeningSpec; look?: { wall: string; floor: string; applianceFinish: 'inox' | 'black' | 'white'; light: 'day' | 'night'; decors?: { front?: string[]; top?: string[] } }
//   decors (2026-11-26): dekori dodati sa „+ Više dekora“ — ostaju kao kvadratići pored „+“ (front = kodovi dekora, top = ključevi radne ploče), najnoviji prvi, najviše 6
// Material dobija: look?: MaterialLook
interface MaterialLook {
  color: string;                   // za tehnički prikaz i kad nema teksture
  texture?: string; repeat?: { w: Mm; h: Mm }; grain: 'length' | 'none';
  finish: 'matte' | 'satin' | 'gloss';                  // roughness 0,85 / 0,55 / 0,2
  license: 'none' | 'maker' | 'cc0' | 'own' | 'bought' | 'check'; source?: string; checkedAt?: string;
}
interface ApplianceModel { id: string; name: string; category: string; niche: string; finishes: string[]; glb: string; sizeKB: number; license: string; source: string; author?: string; status: 'ok' | 'dorada' }

interface ConstructionRules {
  carcassThickness: Mm;                                  // 18
  backMode: 'nailed' | 'groove' | 'inset18';
  backReduction: Mm;                                     // 4 (nabijena)
  frontGap: Mm;                                          // 3
  bottomMode: 'between' | 'under';
  joint: 'screw' | 'dowel+confirmat' | 'minifix' | 'confirmat';  // screw = holšraf 4 × 50 (podrazumevano)
  screw?: Partial<ScrewSpec>;                            // { d 4, length 50, head 18, through 5, pilot 3, edge 37, pitch 150 }
  carcassEdge: EdgeSpec; frontEdge: EdgeSpec;
  deductEdgeFromCutMinThickness: Mm;                     // 1
  wasteFactor: number;                                   // 0.15
  edgeExtra: number;                                     // 0.10
  followGrain: boolean;
  backCutout: { margin: Mm; round: Mm; minWidth: Mm; minHeight: Mm; edgeClearance: Mm }; // 75 / 50 / 300 / 250 / 30
  staplePitch: Mm;                                       // 150
  drawerSlide?: string;                                  // klizač iz SLIDES (engine slides.ts); podrazumevano 'gtv-versalite-h45'
  drawerDepthReserve?: Mm;                               // dubina korpusa iza klizača; podrazumevano 60 (D 560 → klizač 500)
}

interface EdgeSpec { material: string; thickness: number }
interface Material { id: string; name: string; thickness: Mm; kind: 'chipboard' | 'mdf' | 'hdf' | 'worktop'; sheet?: { l: Mm; w: Mm }; grain: boolean }

interface Part {
  elementId: string; pos: string;          // "D2-4"
  name: string; materialId: string;
  qty: number; length: Mm; width: Mm;      // vidi KONSTRUKCIJA.md „Dužina i širina"
  edges: { L1: number; L2: number; W1: number; W2: number };
  cutLength: Mm; cutWidth: Mm;
  note?: string;                           // npr. "izrez 300×250 za V+O"
}
interface HardwareLine { sku: string; name: string; qty: number; unit: 'kom' | 'kpl' | 'par' | 'm'; elementIds: string[] }
```

**Naziv materijala** u UI je uvek `Material.name` iz kataloga, sa šifrom dekora (npr. „Iverica 18 bela W980"). Uz naziv se može dodati uloga („· korpus", „· fronte").

## Engine API
```ts
generateParts(project): Part[]
mergeParts(parts): MergedPart[]          // isti materijal + naziv + mere + kant + napomena
edgeTotals(parts, rules): { edge: EdgeSpec; meters: number; orderMeters: number }[]
hardware(project): HardwareLine[]
accessories(project): { plinthMeters; wallStripMeters; worktopConnectors; siliconeTubes }
wallPanels(project, thickness, depth): WallPanel[]  // 2026-12-02 Project.worktopOnWall?: string[] (wall ids): worktop up the wall, worktop top → wall units' bottom (window: sill, door: gap), into the corner over the other worktop; ZP1…; thickness = WALL_BOARD (zidna obloga 4100 × 640 × 10); panelBoards = wall boards to buy (Σ length / 4100), price role wallPanelPiece; no wall trim on those walls
backCutouts(project): Record<elementId, { w; h; cx; cy; names }>
sheetEstimate(parts, materials, rules): { materialId; areaM2; sheets }[]
autoLayout(input: QuickStartInput, preset): Project      // docs/BRZI_START.md
quote(project, priceList): Quote
compareSuppliers(project, priceLists[]): Comparison
format(mm, unit): string                                  // 720 → "720" | "72,0"
// 2026-11-30 — neravni zidovi i uvoz (docs/NERAVNI_ZIDOVI.md)
wallFit(project, settings?, runs?): WallFit               // trake zazora, uglovi, pod, upozorenja (sa stabilnim `key`)
fitPlaces(project, fit): FitPlace[]                       // numerisana mesta za montažera
fitMaterials(project, fit): [string, string][]            // repro materijal iz izabranih rešenja
importRoom(dxfText, options?): RoomImport                 // slojevi, prostorije, zidovi + profil, otvori, stubovi
importedRoom(result, base): Room                          // osovine zidova + syncWalls
parseDxf(text): DxfPlan                                   // + entities, layers, insunits
customerKindOf(project): 'person' | 'company'
```

## Baza — stvarno stanje (MongoDB, `apps/api/src/models.ts`, odluka 2026-11-20)
- `users.accessTokens` / `users.refreshTokens` (last 10 each): the refresh token reaches the browser only as the httpOnly cookie `kroj_refresh` (SameSite=Strict, Path=/api/v1/auth, docs/BACKEND_MIGRATION.md step 7); the access token is in the response body and kept in the tab's memory.
- `users`, `organizations`, `memberships`, `invites`, `projects` (data = ceo `Project`), `requests`, `offers`, `messages`, `grants`, `files`.
- `stores` (2026-11-30): jedan JSON dokument po ključu, vlasnik radionica (`organizationId`) ili korisnik (`userId`) — `prices`, `suppliers`, `templates`, `workshop`, `looks`, `quote:<projekat>`, `offerImage:<projekat>`, `underlay:<projekat>`, `texture:<izgled>`, `prefs` (korisnik). Rute `/organizations/:org/store[/:key]` (provera članstva) i `/me/store[/:key]`; web `cloud.tsx`. Slike kao data URL u dokumentu (do ~6 MB) dok ne dođe objektno skladište.
- `stores.version` (2026-11-30, docs/BACKEND_MIGRATION.md step 1): bumped on every write; `PUT … { data, base }` → 409 `{ error: 'conflict', current }` when the version moved. Pictures in a store value are `file:<id>` (step 5: `offerImage:*`, `underlay:*`.src, `texture:*`), the bytes in `files`. One-time flags: `catalogMigrated`, `catalogLooksMigrated`. The open project is the preference `kroj.open` (in `prefs`). `prefs` (step 6) = `{ key: string }` of help, 3D view, splitter sizes, chat dock, Pošalji drafts; the browser keeps it in memory only.
- `files` (2026-11-30): `ownerUserId`, `organizationId?` (workshop pictures; without it the user's own — `POST /me/files`, read only by that user), `type`, `size`, `data`, `thumb?` (400 px WebP made in the browser). `POST /organizations/:org/files`, `POST /me/files`, `GET /files/:id` (`?thumb=1`). Request photos keep their own route.
- Browser (2026-12-01, migration step 11): nothing of ours in localStorage, sessionStorage or IndexedDB — settings, projects, pictures, preferences, the workshop plan and the sync bookkeeping live in memory and on the server; the session is the httpOnly refresh cookie. Old browser copies are read once and removed (docs/BACKEND_MIGRATION.md "Implementation").
- `PUT /organizations/:org/grants` (samo vlasnik) — „Aktiviraj“ bez plaćanja dok se ne izabere provajder.

## Baza (Postgres / Supabase), RLS po `organization_id` — prvobitni plan, zamenjen MongoDB-om (gore)
- `organizations` (id, name, plan, trial_ends_at, default_preset, help_default)
- `memberships` (user_id, organization_id, role: owner | designer)
- `projects` (id, organization_id, name, customer, data jsonb = `Project`, updated_at)
- `projects` dobija `resume jsonb` (`ProjectResume`), `progress jsonb` (`ProjectProgress`), `status` — vidi `docs/TOK_PROJEKTA.md`; elementi dobijaju `confirmed_at`
- `element_templates` (id, organization_id, name, group, data jsonb = deo `Element` bez položaja: catalogKey, front, interior, opening, materials; saves_materials, saves_rules)
- `catalog_visibility` (organization_id, catalog_key, visible) — Admin → Katalog elemenata
- `material_looks` (material_id, data jsonb = `MaterialLook`), `appliance_models` (platforma, `ApplianceModel`), `project_images` (project_id, kind 'offer', path, settings)
- `quotes` (id, project_id, frozen_prices jsonb, totals jsonb, pdf_path, created_at)
- `price_lists`, `price_items`, `suppliers`, `materials`, `hardware_catalog`, `workshop_presets`, `subscriptions` — kao ranije

## Katalog i cene (server, 2026-11-30)

Collections `CatalogItem`, `Supplier`, `PriceChange`, workshop `File`s — fields and routes in `docs/ADMIN_KATALOG.md` §8 and `apps/api/src/catalog.ts`. Engine: `catalogImport.ts` (CSV ↔ API rows), `catalog.ts` (`buildPriceList` turns the catalogue's role defaults into the `PriceList` that `quote` takes; `catalogFromPriceList` migrates an old price list).
