# Brief: 2D plan redesign (Prostor)

Status: **built in the app 2026-12-01**, also on Nacrti (Prezentacija · odozgo) and in the PDF offer („Tlocrt“) the same day (engine `kote.ts`, web `PlanArt.tsx`); **designed 2026-12-01** — references `Main` (Realni + Kote) and `MainTehnicki` (Tehnički + Kote). Earlier status: waiting for the next design session (user 2026-11-30 22:00: "redizajnirao bi malo 2D prikaz, ovu sliku bi
uzeo kao primer … hoću sledeće u dizajnu da odradim"). Example the user gave: `design/ref/2d-plan-primer.png`
(an AI-made illustration of a kitchen plan, French labels). It is a **style reference only**: we copy the way the plan
reads, not the picture, its texts or its layout.

## What the example does well (to bring into Kroj)

1. **Walls with poché:** thick, solid dark grey (≈ #4A4743) walls with the real thickness, clean corners and
   openings cut out. Outside of the room stays white / paper.
2. **Warm floor:** the room is a light beige floor (≈ #EFE9DF) with a very faint tile / board grid; the drawing grid
   of the editor stays under it, lighter.
3. **Units seen from above in their materials:** tall units and fronts in the chosen decor colour (wood tone),
   worktop light (its decor), a slim shadow on the room side so units read as volumes. Labels of tall units inside
   them in small caps ("VISOKI · RERNA", "VISOKI · FRIŽIDER").
4. **Appliances and sink as symbols:** double-bowl sink with drainer and tap, hob as a black glass rectangle with
   rings, oven / microwave / fridge fronts as thin dark strips on the unit front, stools at the island.
5. **Dimension chains outside the walls:** overall wall lengths and the chain of unit widths along the wall
   (60 cm · 1,10 m …), opening widths and their distances from corners on the other walls; ticks at the ends,
   value above the line, unit as chosen (mm / cm / m).
6. **Clearances inside the room:** arrows between unit fronts / island / walls with the value ("100 cm") — the
   passages a customer cares about.
7. **Doors and windows readable:** door leaf + dashed swing arc, double doors with two arcs, window frame lines in
   the wall.
8. **Legend** at the bottom (units, sink, hob, …) and a calm palette — it looks like a plan a customer understands.

Decorations (plants) are not needed; at most an optional "Ukrasi" layer later.

## How it fits Kroj (proposal for the design session)

- **Prikaz: Tehnički | Realni** on the 2D plan too (same toggle as 3D, same place in the toolbar).
  *Tehnički* = today's plan (lines, editing first). *Realni* = this style: materials from the project
  (`look.decors` / chosen board items from the catalogue), appliance symbols, floor colour.
  Editing (drag & drop, snapping, selection, panel) works in both; selection = green outline + handles on top of the realistic drawing.
- **Kote (dimensions) layer**, toggle in the toolbar: chains outside the walls + clearances inside. Clearances
  are computed by the engine (front to front, front to island, island to wall) and checked against the preset
  (`docs/STANDARDI.md`, e.g. passage ≥ 900 / 1000 mm, 1200 between two rows): too small = orange value + a check
  entry (never blocking, rule 6).
- **Legend** as a small collapsible card (bottom-left, above Provera) — only symbols present in the plan.
- **Same drawing in Nacrti and the PDF offer:** "Tlocrt" sheet in Realni style for the customer, Tehnički for the
  workshop (`docs/NACRTI_I_IZVOZ.md`).
- Works with the full-screen grid (2026-11-30) and the uneven-wall markers (`ProstorZidovi`): markers stay on top.

## Deliverables of the design session

1. `Main` (Prostor) in **Realni** with the Petrović kitchen: walls with poché, floor, units in decors, sink / hob /
   oven / fridge symbols, dimension chains, clearances, legend; toolbar with Tehnički | Realni and a Kote toggle.
2. Same in **Tehnički** with Kote on (to show the dimension layer alone).
3. A small spec of the symbols (sizes, colours, line widths at 1:50 / 1:20 zoom) in this file, for Claude Code.
4. Update `Pocetna` Prostor section and `KupacEditor` if they show the plan.
Then the usual export / screenshot / commit and a PROGRESS task for Claude Code.

## Spec of the drawing (as designed 2026-12-01, `design/Main.dc.html`, block "2D plan art")

All in world mm; line widths and text sizes are given in screen px and converted with `mm per px = view width / plan width px`
(so they stay the same size when zooming). One SVG layer under the interactive boxes; the boxes stay for clicks and
selection, transparent in Realni.

| Thing | Realni | Tehnički |
|---|---|---|
| Floor | room polygon `#EFE9DF` + tile grid 300 mm `#E2D9CA` (1 px) | grid only (today) |
| Walls | stroke = wall thickness, `#4A4743`, square caps | today's black boxes |
| Window | wall cut white, two frame lines `#4A4743` 10 px on both faces, glass line `#7FA8CC` 2.2 px, jamb lines | today's blue box |
| Door | wall cut in floor colour, leaf `#6B4A33` 3 px from the hinge, dashed arc `#8A8378` 1.3 px (5 / 4) | today's box + arc |
| Low units | worktop 600 deep `#E9E3D7`, outline `#D3CABA` 1.2 px, soft shadow under; label (D1…) mono 10 px `#8A8378` at the front | today's boxes |
| Sink | two bowls `#C9CED3` / inner `#B4BBC2` with drain dots, ribbed drainer `#D7DBDF`, tap circle + spout at the back | — |
| Hob (on the oven unit) | black glass `#1E1F21` 25 mm inset, four rings `#5C6066` (Ø 220 / 170) | — |
| MSP | small caps "MSP" `#8A8378` | — |
| Tall units | front decor `#B98E5F` (later: the project's front decor), grain lines, outline `#8E6A43`, dark front strip, shadow 20 mm; text white caps "VISOKI · V1" + kind (OSTAVA, FRIŽIDER, RERNA…) | today's boxes |
| Upper units | dashed outline `#6B4A33` 1.2 px (6 / 4) when "Gornji" is on | today's dashed green |
| Selection / problem | green tint + green border / red tint + red border on top | today |

Kote (both views, toggle in the toolbar, default on):
- Outside every wall (side away from the room): row 1 = chain of unit widths on that wall (low + tall), or the
  openings chain (door / window positions) when the wall has no units; row 2 = inner length. Extension lines `#A59D90`
  0.8 px, dimension line 1 px, 45° ticks 1.4 px, values mono 10.5 / 11.5 px (bold for the overall), readable from
  below or from the right; segments under 140 mm get no text. While Kote is on, the old wall length labels are hidden.
- Clearances: from the middle of each run's front (worktop 600 / tall depth) straight across to the nearest wall face
  or other run front; arrow both ends, value in a white box at 30 % of the arrow; below 1000 mm orange `#C2410C` on
  `#FBE3D3` with "· uzak prolaz" (later from the preset, and the same warning in Provera, never blocking).
- Toolbar: after the legend button a separator, a segmented control **Tehnički | Realni** (168 px, small) and a
  **Kote** icon toggle. The view is remembered (`kroj.plan2d` today → user prefs on the server).
- Legend: in Realni the legend lists the realistic symbols (wall, floor, worktop, tall in decor, sink, hob, upper,
  door, window, clearance, installation letters).

### Revision 2026-12-01 08:30 — closer to the example (user: "nisi uzeo primer slike")
These values replace the table above where they differ:
- Paper around the room `#F6F3EC`, editor grid at 35 % in Realni; floor `#EEE8DE` with 600 mm tiles `#E3DBCD`.
- Walls `#5A5652`. Soft shadows under everything standing on the floor (3 layers, 45 / 28 / 14 mm, 5–8 % brown-black).
- Worktop `#F5F1EA` / outline `#D8CFC0` with a front edge line `#E2DACB`; stainless sink (`#C3C7CA` deck, bowls `#9DA3A8`); hob `#1C1D1F` with double rings.
- Tall units wood `#B8874F` / `#8A6034`, lighter inset panel, grain; front shows the appliance: black panel with knobs for oven / oven + microwave, grey panel for the fridge, otherwise a handle line. Labels **dark** caps on the wood (e.g. "VISOKI / OSTAVA" + "V1"), not white.
- Door leaf = wooden board 40 mm `#B8874F`, opened 90°, dashed arc; window frame lines in wood.
- Kote in Realni: **filled arrowheads** (not ticks), lengths written for customers — under 1 m in cm ("60 cm"), from 1 m in metres ("1,10 m"); under each chain value the **name of the unit** in small caps (UGAONI, SUDOPERA, MSP, FIOKE, RERNA, DONJI, VISOKI; VRATA / PROZOR on walls without units); the overall row reads "ZID A · 3,20 m". Tehnički keeps ticks and the mm / cm setting.
- Clearances: line broken around the value (no box), arrowheads at both ends; orange box only when too narrow.
- Legend strip at the bottom centre in Realni (VISOKI · RADNA PLOČA · SUDOPERA · PLOČA · GORNJI · PROLAZ).
- "Uklopi" leaves 950 mm around the room when Kote is on (room for two dimension rows).
