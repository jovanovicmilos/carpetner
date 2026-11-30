# Brief: 2D plan redesign (Prostor)

Status: **waiting for the next design session** (user 2026-11-30 22:00: "redizajnirao bi malo 2D prikaz, ovu sliku bi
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
