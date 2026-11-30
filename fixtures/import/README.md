# Import templates (docs/ADMIN_KATALOG.md §6)

Example files for `Katalog i cene → Uvezi`. The app serves copies as "Preuzmi šablon" (apps/web/public/templates/) and
shows the same columns + example rows in step 1 of the import. UTF-8, separator `;` (`,` is detected too), decimal
comma or point, prices in RSD (stored in para). `slika` = file name inside the optional ZIP, or an https URL.
`svojstva` (okov) = `key=value` pairs separated by `|`. Each file is also an import test: importing it into an empty
workshop must give exactly these rows, export must give the same file back (round trip).
