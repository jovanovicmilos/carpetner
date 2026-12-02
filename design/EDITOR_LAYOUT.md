# Editor layout: tools left, sidebar right (2026-12-02)

User (2026-12-02): "sidebar uvek sa desne strane sa elementima, a toolbar levo vertikalno … neke tekstove zameni ikonicama
(tipa tehnički / realni) samo da ima tooltip … sidebar je desno osim u administrativnom delu, u delu gde je editor da bude
očekivan desno, sa sličnim dizajnom za svaku stranu, samo sa različitim opcijama".

Applies to every **editor / project page** (Prostor, Pogled na zid, 3D, Nacrti; Elementi and Konfigurator next).
Not to the admin area (Katalog i cene, Podešavanja keep their left menu) and not to the site.

```
┌ project bar (steps, mm / cm, Pomoć) ──────────────────────────────────────────────┐
│ rail │                 canvas / drawing                         │  sidebar (right) │
│ 56px │  title + small content tabs (e.g. Zid A / Zid B) top-left │  240–320 px      │
│ icons│  floating cards inside the canvas: Provera bottom-left    │  page options:   │
│      │  (left = 64 px, clear of the rail), zoom bottom-right     │  Biblioteka /    │
│ ...  │                                                          │  Izvoz + Legenda │
│ prim.│                                                          │  Izgled za kupca │
└──────┴──────────────────────────────────────────────────────────┴──────────────────┘
```

**Tool rail (left, vertical):** 56 px wide, white, border-right `#DDD8CE`, full height of the body, padding 10 px 0.
- Buttons 40 × 40, radius 8, icon 16–20 px (lucide-style stroke 1.6–1.8). No text in the rail: every button has an
  `aria-label` and a **tooltip to the right** (dark `#1F2B24` / `#F3F1EC`, 12.5 px) with the full name and shortcut.
- States: radio choice (view / style / mode) = dark `#1F2B24` with white icon; on/off toggle = light green
  `#E2EFE6` with `#1D4632` icon; hover `#F3F1EC`; primary action (export / picture for the offer) = green `#2E6B4E`.
- Groups separated by a 28 px hairline; order top → bottom: navigation / mode → view (Tehnički / Realni etc.) →
  show / hide toggles → page actions; a spacer pushes print / export / primary action and the help (i) to the bottom.
- In the app: shadcn `Button` (variant ghost, size icon) + `Tooltip` (side="right"), `ToggleGroup` for radio groups.

**Sidebar (right):** the page's options, same look everywhere (white, border-left, 18–20 px padding, h2 17 px, group
labels in small caps). Prostor: Biblioteka (collapsible; the chevron points right to close); Nacrti: Izvoz, Legenda,
Strana otvaranja; 3D: Izgled za kupca; Pogled na zid: Instalacije + Provera rasporeda.

What each rail holds (references, 2026-12-02):
| Page | Rail |
|---|---|
| Prostor (`Main`, `MainTehnicki`) | Izaberi (V) · Crtaj zidove (W) · **+ Prilagođeni element** (light green, opens the Konfigurator; removed from the library) · Poništi · Mreža · Pravi uglovi · Gornji elementi · Legenda · **Tehnički / Realni (icons)** · Kote · (i). Library is on the right. |
| Nacrti | Spreda / Odozgo / Radne ploče · Prezentacija / Kombinovano / Tehnički · Brojevi / Kote / Smer otvaranja / Instalacije · Štampaj · PDF A3 (primary). The old horizontal tool row is gone. |
| 3D (`Pogled3D`) | Tehnički / Realni · Puno / Providno + Instalacije (tehnički) or Dan / Veče (realni) · Spreda / Odozgo / Izometrija · Snimak PNG · Slika za ponudu (primary). Title "3D prikaz" sits top-left on the canvas. |
| Pogled na zid (`Zid`) | Nazad na plan · Fronte · Instalacije kroz korpus · Dodaj vodu / struju / gas. Title + Zid A / Zid B tabs stay at the top of the canvas. |
| Elementi, Konfigurator | to do in the same way (form / properties in the right sidebar, tools in the rail). |
