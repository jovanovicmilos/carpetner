# Seed: real suppliers (user 2026-12-02)

`pnpm seed` loads these after the import templates (`fixtures/import`): two real suppliers with some of their products and
pictures, read from their public websites on 2026-12-02. Same columns as the import templates. Pictures in `slike/`
(product photos and logos from the suppliers' sites, shrunk to ≤ 800 px) are uploaded and attached like the ZIP of the
import dialog.

- **Kastor d.o.o.**, Ribarska 11, Jagodina — https://kastor.rs (PIB not on the site; delivery 3.500 RSD under 50.000,
  2.000 RSD from 50.000 — only the first fits the supplier fields).
- **Pinoles d.o.o.**, Južni bulevar 2, Beograd — https://www.pinoles.com (PIB 102007958; free delivery from 20.000 RSD is
  read from the site's cart line; wholesale delivery within 24 h).

Prices: with PDV, regular price (not the sale price), as on the product page that day. Boards are sold per m² on both
sites; here they are per ploča = price per m² × sheet area (e.g. Kastor W10300: 1.416 × 2,8 × 2,1 = 8.326,08). Worktops
stay per m, as the sites sell them.

Imported items get roles (`uloga`) where they fit, but no default (Podrazumevano): the workshop picks that in Katalog i cene.

Not on these sites (or not with a price), so not here: hinge with mounting plate (Kastor's GTV hinge is without plate,
no role), plinth clips, plinth, wall-unit hangers, worktop wall strip, screws / confirmats / dowels, sanitary silicone,
aluminium sink pad, cutting and edge-banding prices, appliances. Kastor has no HDF back panel and only a 0,4 mm
edge band (left out).
