# Uneven walls and room import (DXF / scanner)

Status: **implemented 2026-11-30** (steps 1–4 + montažni list; see "Implementation" at the end). Design 2026-11-30 (user: "da se importuje DXF po želji i neravni zidovi … da vidimo kako izgleda skica pre
učitavanja … elementi ne moraju da se prilagođavaju, ali mora postojati upozorenje i gde treba dodati lajsne prilikom
montaže, ili šta god odabere stolar"). References: `design/screens/UvozProstora.*` (import dialog) and
`design/screens/ProstorZidovi.*` (warnings on the plan). Test rooms: `fixtures/rooms/` (made by `tools/make_rooms.py`).

The model stays square. Units are never bent to fit the wall. Kroj **measures** the difference and tells the fitter
what to do and where, the way a good fitter already does on site.

## 1. Trade practice (what fitters do, researched 2026-11-30)

| Problem | Usual practice | In Kroj |
|---|---|---|
| Wall not flat (bow, hollow, plaster lump) | Carcasses stay square and level. Small gaps behind the worktop get silicone (up to ~3–4 mm). Bigger gaps: the worktop is **scribed** to the wall, or a **wall strip** (zidna lajsna / upstand) covers the gap. | warning per run segment + suggested solution, the fitter can choose another |
| Corner not 90° | Units follow each wall. The corner unit (blind corner) absorbs the difference; the worktop joint is cut at the real angle (mitre at half the angle, e.g. 46.5° for 93°). A triangular void stays behind the units. | warning at the corner, worktop cut angle, gap at full depth |
| Run ends at a wall that is not square / not plumb | **Filler (passe)** or **end panel** scribed to the wall; ordered wider than needed (scribe allowance, usually +20 mm). Out of plumb: extended / scribed side panel on tall units. | warning at the run end, filler width "+20 za skrojavanje" in the cut list |
| Floor not level | Adjustable legs take it up (typically 20–30 mm of travel); the **plinth (sokla)** is scribed to the floor. | warning per run when the difference is above the plinth limit, error-level when above the leg range |
| Wall leans (out of plumb) | Wall units hang on a rail and are packed; tall units get a scribed side or filler. | uses the wall's plumb value |

Reference for what counts as "normal": DIN 18202 flatness / angle tolerances for finished walls and floors (e.g. a
finished floor may be about 10 mm off over 4 m). Kroj does not judge the builder: it only measures and plans the fix.

## 2. Model

```ts
interface Wall {                      // existing fields unchanged
  /** Measured face of the wall: deviation from the straight wall line (a → b), every 100 mm or at scanner points.
   *  `dev` > 0 = the wall comes INTO the room. Missing = perfectly straight. */
  profile?: { at: Mm; dev: Mm }[];
  /** Top of the wall vs the bottom at 2600 mm height (or room height), > 0 = leans into the room. */
  plumb?: Mm;
}
interface Room {
  /** Floor level along a wall: height difference start → end of that wall (> 0 = higher). Several walls allowed. */
  floor?: { wallId: string; start: Mm; end: Mm }[];
}
```

Corner angles are not stored: they come from the wall points (`a` / `b`), as today. A wall's straight line for
`profile` is the chord a → b, so a straight wall from a plan and a measured wall from a scanner use the same model.

Workshop settings (Podešavanja → Montaža), defaults, all in mm unless noted:

| key | default | meaning |
|---|---|---|
| `ignore` | 2 | gap up to this: nothing |
| `silikon` | 4 | gap up to this: silicone |
| `lajsna` | 15 | up to this: wall strip (base units) / cover strip "maska" (wall and tall units) |
| `skrojiti` | 40 | up to this: scribe the worktop / panel to the wall (order it deeper by the gap) |
| above | – | "proveri": check the measure, move the units or add a filler panel |
| `angleTol` | 0.3° | corner treated as square below this |
| `legAdjust` | 25 | leg travel |
| `soklaScribe` | 3 | floor difference under a run above which the plinth is scribed |
| `scribeAllowance` | 20 | extra width ordered on fillers / end panels for scribing |

## 3. Rules (engine `wallFit(project, settings)` — pure, deterministic)

Bands (height ranges checked on the wall): base 100–900, wall units 1400–2120, tall 0–2100.
Depth for corner gaps: base 600, wall 350, tall 600 (from the units themselves in the engine).

1. **Back line.** Units on one wall that stand on the floor (base + tall) keep one front line, so they share one
   back line; wall units have their own. The back line is moved into the room by `o` = the largest `dev` along the
   line (all bands of its units, including plumb at the band's heights). Units never go into the wall.
2. **Gap** at each point (10 mm steps) = `o − dev` (the smallest `dev` over the band's heights).
   Neighbouring points with gap > `ignore` form one **strip** (from – to along the wall, max gap). Solution = the
   setting the max gap falls into. The fitter can pick another solution per strip (§4).
3. **Corner** where a run starts or ends: `deviation = angle − 90°`. Above `angleTol`: gap at depth =
   `depth × tan |deviation|`.
   - Both walls of the corner have runs (L / U): worktop joint at the real angle, cut = angle / 2; the corner unit absorbs it.
   - Obtuse ("tupi") at a run end: gap opens to the front → filler / side scribed, `+scribeAllowance`.
   - Acute ("oštri") at a run end: the room is shorter at the front by the gap → move the unit or scribe its side.
   - A tall unit against a side wall with `plumb`: gap at the top = `plumb × 2100 / roomHeight` → extended side / filler scribed in height.
4. **Floor** under base / tall runs: difference over the run. `> soklaScribe` → plinth scribed; `> legAdjust` → legs
   are not enough (warning in red: packing or a base frame).
5. Warnings (codes, Serbian text in the app): `zid-neravan`, `ugao-nije-90`, `zid-nije-vertikalan`, `pod-neravan`.
   Like all standard warnings, they never block (CLAUDE.md rule 6).

`fixtures/rooms/*.json` → `expected` is exactly the output of these rules for each room; the engine test loads each
JSON, builds the room from `walls` (+ `profile`, `plumb`, `floor`) and the units from `runs`, and compares
(`tolerance`: 0.5 mm, 2 mm for the scanner file).

## 4. What the fitter gets

- **On the plan (Prostor):** orange strips along the wall where a gap is, numbered; corner badge with the angle;
  floor badge. Click = the wall's panel with the **flatness chart** (profile, back line, gap filled) and per strip a
  Select: *Zidna lajsna · Skrojiti radnu ploču · Silikon · Maska · Ništa (prihvatam)*, the suggestion marked
  "predlog". The choice is saved in the project (`project.fit?: Record<warningKey, solution>`), so it syncs.
- **Provera** (bottom-left check card): a "Montaža" group with these warnings.
- **Cut list / order:** chosen solutions become items: wall strip in metres (rounded to the supplier's bar length,
  default 3 m), silicone tubes (1 per 6 m of joint), fillers / end panels ordered `+scribeAllowance`, worktop ordered
  deeper by the gap where "Skrojiti" is chosen. Plinth: "skrojiti po podu" note.
- **Montažni list** (PDF for the fitter, with the drawings): the plan with the numbered strips and the list.

## 5. Import (Uvezi prostor)

Entry points: Prostor → ⋯ Projekat → "Uvezi prostor (DXF, skener)"; Brzi start → "Imam crtež / sken";
Nacrti → existing "Uvezi plan" stays for the underlay (drawing aid) and offers "Napravi zidove iz crteža".

Dialog (reference `UvozProstora`): the sketch is always shown **before** anything is loaded.

1. **File** — DXF (R12 … 2018, ASCII), units from `$INSUNITS` (missing → ask: mm / cm / m). DWG: later (server convert).
   One check measure: "Zid A je u crtežu 3800 mm — izmeri ga" → if different, scale.
2. **Layers** — every layer with its colour and number of entities; role per layer: *Zidovi · Otvori · Ne uvozi*.
   Guess from the name: `ZID|WALL|SCAN|MUR` → Zidovi; `PROZOR|VRATA|OTVOR|DOOR|WIN` → Otvori; text, dimensions,
   hatch, furniture (`KOTE|DIM|TEKST|TEXT|NAMES|FURN|HATCH`) → Ne uvozi. Layer "0" with only one closed polyline →
   Zidovi (scanner file).
3. **Room** — closed contours found on the wall layers; with two lines per wall (architect), the inner face of the
   room the user clicks; wall thickness = distance to the parallel outer line. Several rooms → click one (preselected:
   the largest closed one, or the one named KUHINJA by a TEXT inside it).
4. **Walls from points** — the contour is split into walls at corners (direction change > 8° over 150 mm); each wall =
   chord + `profile` (deviation of the points, kept if any |dev| > `ignore`). Toggle: "Zadrži stvarni oblik zidova
   (preporučeno)" / "Ispravi zidove (zanemari odstupanja)". Short jog pairs into the room (≤ 1000 wide, ≤ 600 deep)
   → proposed as a column / chimney obstacle on the merged wall; recesses stay walls (niche). Openings: gaps in the
   contour → door; lines on Otvori layers across the wall → window (sill / height asked later, defaults from preset).
5. **Measurements not in a 2D file** — plumb per wall and floor difference: optional inputs (fitter's spirit level /
   laser); a 3D scan can fill them later.
6. **Preview modes:** *Crtež* (file as is, layers coloured by role) · *Prepoznato* (walls A, B, C … angles, openings,
   obstacles) · *Odstupanja ×20* (profiles exaggerated, strips for a default kitchen if the project has no units yet).
   Table under the sketch: wall, length, angle at start, flatness (max − min), plumb.
7. **Učitaj u prostor** — replaces the room (asks if the project already has units; units stay on their walls by id
   where the walls match by length ±50 mm) and opens Prostor with the warnings.

Test files: `fixtures/rooms/` — 01 straight control, 02/03 corners 87° / 93°, 04 trapezoid, 05 bow +12, 06 hollow −9,
07 column + niche, 08 real kitchen (bow + lump + 91.2° + plumb + floor), 09 the same as a scanner export (one
polyline, point every 50 mm, ±1.5 mm noise, door as a gap), 10 architect's flat plan (double lines, door arcs,
dimensions, furniture, a second room). No public "as-built" DXFs with uneven walls exist; these imitate what a laser
scanner (2Dscanner, Leica DISTO + DST 360, Flexijet) exports.

## Implementation (2026-11-30)

| Part | Where | Test |
|---|---|---|
| Model: `Wall.profile`, `Wall.plumb`, `Room.floor`, `Project.fit` | `packages/engine/src/types.ts` | — |
| Rules §3: `wallFit`, `fitRuns`, `DEFAULT_FIT` | `packages/engine/src/wallFit.ts` | `wallFit.test.ts`: all 10 rooms = `expected` |
| Places + materials §4: `fitPlaces`, `fitMaterials`, `solutionsFor`, `SOLUTION_NAME` | same | 08 gives the reference's five places and its materials |
| Import §5: `importRoom`, `importedRoom`, `guessRole`; `parseDxf` keeps entities / layers / `$INSUNITS` | `packages/engine/src/roomImport.ts`, `dxfImport.ts` | `roomImport.test.ts`: 01–10, 07 column, 09 ≈ 08, 10 picks the kitchen, units |
| Dialog "Uvezi prostor iz crteža" | `apps/web/src/RoomImportDialog.tsx` (Prostor → ⋯ Projekat) | `e2e/uvoz.spec.ts` |
| Prostor: strips, numbered places, ×20, panel, Provera → Montaža | `apps/web/src/FitLayer.tsx`, `Editor.tsx` | `e2e/uvoz.spec.ts` |
| Montažni list PDF | `apps/web/src/montazniListPdf.ts` | `e2e/uvoz.spec.ts` (download is a PDF) |
| Repro materijal | Krojna lista → Okov i repro materijal (`fitMaterials` rows) | — |

Decisions made while building it:
- The analysis works on the **stored profile** (samples every 100 mm, 0.1 mm, linear between), not on the true wall curve —
  the engine only has the samples; `tools/make_rooms.py` does the same, so `expected` matches exactly.
- Corners are found by **shared wall end points**, not by contour order (Brzi start rooms have no closed contour).
- Import: corners = turn > 8° over 150 mm, at least 140 mm apart (a 150 mm niche stays two corners); a jog into the room
  ≤ 600 deep and ≤ 1000 wide becomes a column obstacle and the walls either side merge (`columns: false` keeps walls);
  wall thickness = distance to the outer face that holds the room, else 200; a scanner's open polyline with a gap ≤ 1500
  is closed and the gap becomes a door.
- Units and installations stay on walls with the same id and length ±50 mm; their old `side` is dropped (default = room side).
- A place = a stretch of one wall with all its bands (base + wall + tall share a number), a corner, or a floor along a wall.
  Corner and floor places show the fix; only wall strips have a choice (Select).
- Materials: wall strip in bars of 3 m + 2 caps per wall, maska in metres, silicone 1 tube per 6 m, "skrojiti" = order
  deeper by the gap, passe +`scribeAllowance` at an obtuse / out-of-plumb run end, plinth scribed to the floor.
- The places live in the Provera popover ("Montaža") instead of the reference's separate bottom-left card (spec §4).
- Montažni list (A4 landscape, vector): plan with units and numbered places · places with the chosen solution and a tick
  box · "Za montažu — poneti" · flatness of each measured wall. No design reference exists for it.

Known limits: at off-square corners the editor's inner length (axis − th/2 at an inside corner, + th/2 at an outside
one) differs from the real face by th/2 · cot(angle) (≈ 5 mm for 200 mm at 87°); DWG is not read; real scanner /
architect files beyond the 10 test rooms are untested.

Entry points (2026-12-01): Prostor → Projekat → "Uvezi prostor (DXF, skener)"; Brzi start → "Imam crtež / sken (DXF)"
under the intro line (a new project with the drawing's room, no units — autoLayout needs the I / L / U room; the name,
customer, place, unit and preset from the form; opens Prostor); Nacrti → "Napravi zidove iz crteža (DXF, skener)" under
"Uvezi plan stana … kao podlogu" (opens Prostor with the dialog open, so the usual "units would go" question and Poništi
apply). Neither button is in the design references (BrziStart, Nacrti): placed as dashed outline buttons like the
underlay one; to Claude Design when those screens are next redone.
