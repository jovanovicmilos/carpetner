# Requests for Claude Design

The user's design requests, written as a prompt for Claude Design. Code follows the design only after the user says the
design is finished and tells Claude Code to start (user 2026-12-02: "nemoj ti ništa da menjaš bez Claude Design-a").

## 2026-12-15 · Prostor (2D plan) — hide the lower units and dimension the wall units — DONE in design 2026-12-15 (references KoteOba, KoteGornji, KoteGornjiTeh, KoteDonjiTeh + Main / MainTehnicki; source design/src/kote/gen.py) — IMPLEMENTED 2026-12-15

User 2026-12-15: "treba da postoji dugme da se isključe donji elementi, kao što postoji isključi gornje, i da onda vidim
kote i za gornje nekako, a ne samo za donje". Today the left rail has one toggle „Gornji elementi: prikaži / sakrij“
(`showUp`, Editor.tsx) and Kote chain only the lower / tall units, wall obstacles and openings (engine `planDimensions`).
Plan in code after the design: a `showLow` toggle next to `showUp`; when the lower units are hidden and Kote are on, the
chain along each wall measures the wall units (and the free space between them) instead of the lower ones.

### Prompt (paste into Claude Design)

> **Prostor (2D plan) → leva traka alata — prikaz donjih elemenata i kote za gornje.**
>
> **1. Novo dugme na traci:** odmah iznad postojećeg „Gornji elementi: prikaži / sakrij“ dodaj **„Donji elementi:
> prikaži / sakrij“** (isti toggle stil, nova ikonica u paru sa ikonicom gornjih, npr. donji sloj naglašen). Isto i u
> meniju desnog klika na praznom planu („Sakrij donje elemente“ / „Prikaži donje elemente“) i u pomoći „Alati na planu“.
>
> **2. Kote za gornje elemente:** kad su donji sakriveni a Kote uključene, lanac kota uz zid meri **gornje elemente i
> prazan prostor između njih** (isti izgled lanca: širine elemenata, praznine, pa ukupna dužina zida). Predloži da li
> pored kote ide mala oznaka da su to mere gornjih (npr. „GORNJI“ na početku lanca), da se ne pomeša sa donjima.
>
> **3. Oba sloja upaljena:** predloži da li tada ostaje samo lanac donjih (kao danas) ili dva lanca (donji bliže zidu,
> gornji dalje), a da plan ne postane pretrpan.
>
> **Stanja za nacrtati:** primer „Kuhinja Petrović“, Tehnički i Realni prikaz: (a) oba sloja, (b) donji sakriveni — kote
> gornjih, (c) gornji sakriveni — kote donjih (kao danas).

## 2026-12-03 · 3D Izgled — own group "Iznad" (units stacked on wall units): own fronts and own carcass — DONE in design 2026-12-03 (references Pogled3DIznad, IznadIzabrano; source design/src/iznad/gen.py) — IMPLEMENTED 2026-12-03

User 2026-12-03: "ako se dodaju elementi iznad oni mogu da imaju svoj dizajn za fronte i korpus, kao što imaju zasebno
donji i gornji". Today a stacked unit (`Element.on`, kind `wall`) belongs to the Gornji front group; Korpus is one for the
whole project (per unit only via Element → Korpus). Plan in code after the design: a fourth group `iznad` (= `e.on` set)
in `look.ts` (FRONT_GROUPS, groupFront, withFrontMaterial) and a carcass per group; cut list / quote / Poređenje already
follow the element materials, so they need only the end-to-end check.

### Prompt (paste into Claude Design)

> **Pogled 3D → panel „Izgled za kupca“ — nova grupa „Iznad“ za elemente koji stoje na gornjim elementima (do plafona).**
>
> **1. Fronte → Kombinacija:** pored Donji / Gornji / Visoki četvrti red **„Iznad“** (isti izgled: naziv levo, ime dekora
> desno, red malih kvadratića sa „+“). Prikazuje se samo kad u projektu postoji element iznad. Podrazumevano prati Gornji
> dok se ne izabere drugačije. U režimu „Jedan dekor“ i on uzima taj dekor.
>
> **2. Korpus po grupi:** danas jedan red „Korpus · svi elementi“. Predloži kako da korpus može da se bira **posebno za
> Donji / Gornji / Visoki / Iznad** (npr. isti Tabs „Jedan dekor | Kombinacija“ kao kod Fronti), bez da panel postane
> mnogo duži. Element sa svojim korpusom (Element → Korpus) i dalje zadržava svoj — sitna napomena ostaje.
>
> **3. Prostor → izabran element iznad:** u panelu „Stoji na G3 …“ dodaj red „Dekor fronte · grupa Iznad“ (kao kod
> ostalih grupa), da se vidi kojoj grupi pripada.
>
> **Stanja za nacrtati:** primer kuhinje sa G5 iznad G3; Kombinacija: Donji hrast, Gornji bela mat, Iznad antracit;
> korpus Iznad antracit, ostali bela.

## 2026-12-02 11:20 · DONE in Claude Design: editor layout (rail left, sidebar right) — see `design/EDITOR_LAYOUT.md`

Items 2 and 4 below are answered by it (tools = left rail with icons + tooltips; Biblioteka is the right sidebar).

## 2026-12-02 · Prostor (2D plan) and today's additions — WAITING FOR CLAUDE DESIGN

Already in code before this rule (temporary, to be redone from the design): the ⋮ Projekat menu in the project bar,
the vertical drawing tool bar on the left of the plan, X/Y at the very top right. Not started: the narrow library.

### Prompt (paste into Claude Design)

> Redizajn ekrana **Prostor** (2D plan, referenca `design/screens/Main.html`) i dopuna referenci za novine od 2. 12. Ostaje
> Kroj tema (Tailwind v4 + shadcn/ui new-york, naše boje / radijus / font), sav tekst na srpskom (latinica). Gde god je
> moguće, **umesto teksta predloži ikonicu sa tooltipom** (npr. Tehnički / Realni, „Odstupanja ×20“, Kote, Legenda,
> Lepljenje na mrežu, Pravi uglovi, Gornji elementi) — tooltip daje puno ime i prečicu.
>
> **1. Meni „Projekat“** — više nije dugme na platnu. Ide kao ikonica (⋮ ili slično) u traci projekta, levo od mm / cm.
> Stavke: Uklopi prikaz · Učitaj primer · Uvezi prostor (DXF, skener) · — · Novi prazan prostor. **„Brzi start“ se izbacuje
> iz ovog menija.** (Kupac nema traku projekta: predloži gde je njegov meni — Pošalji stolaru, Složi ponovo iz vodiča.)
>
> **2. Alati za crtanje** — **uspravna traka, levo na platnu** (uz biblioteku). Redom: Izaberi i pomeri (V) · Crtaj zidove (W) ·
> Poništi (Ctrl+Z) · Lepljenje na mrežu 5 cm · Pravi uglovi · Gornji elementi prikaži / sakrij · Legenda · Tehnički / Realni ·
> Kote i prolazi · Odstupanja zidova ×20 (samo kad zid ima profil) · pomoć (i). Redizajniraj je: grupe, razmaci, aktivno
> stanje, sve kao ikonice sa tooltipom. Legenda se otvara pored trake. Panel „Provera“ (dole levo) ne sme da prekrije traku.
>
> **3. Koordinate kursora** (X · Y mm) i red sa prečicama (Desni klik: opcije · Del: obriši · Ctrl+Z · Esc) — **skroz gore
> desno** na platnu.
>
> **4. Biblioteka (levi sidebar)** — smislenije otvaranje i zatvaranje: **nikad ne nestaje**. Otvorena: kao sada (Elementi /
> Prepreke, pretraga, Prilagođeni element, Ručke u projektu, dva elementa u redu). **Suzena: uska kolona, jedan element u
> redu** (sličica + naziv + širina), i dalje se klikne ili prevuče na zid. Jasno dugme za suzi / proširi.
>
> **5. Ostale novine od danas, nacrtaj ih u referencama:**
> - **3D → Izgled za kupca → Pod**: 8 kvadratića — Hrast parket, Svetli hrast, Orah parket, Riblja kost, Bele pločice,
>   Sive pločice, Bež pločice 30 × 60, Tamne pločice.
> - **3D → Izgled → Radna ploča**: prekidači „Dodaj radnu ploču na zid A“, „Dodaj radnu ploču na zid B“ (po jedan za svaki
>   zid sa radnom pločom).
> - **Krojna lista**: kartica „Radne ploče (zid) 10 mm · dekor radne ploče — N ploča, 4100 × 640 · komadi“; na dnu svake
>   tabele prazan red za unos novog dela (naziv, kom, dužina, širina, kant, +); u svakom redu korpa; dijalog „Obrisati red
>   iz krojne liste?“ (Otkaži / Obriši red); traka „Obrisan red „…“ · Poništi“; dugme „Vrati obrisane redove (N)“.
> - **Ponuda**: upozorenje „Nema cene u cenovniku za: … — ove stavke su računate 0 RSD“ (i za okov, radne ploče (zid), rad).
> - **Traka projekta**: koraci redom Prostor · 3D · Nacrti · Elementi · Krojna lista · Ponuda.
>
> Raniji spisak za tebe (PROGRESS 2026-12-01) i dalje važi: Element iznad (dugme / stavka menija, traka na planu), Dubina i Od
> poda u Izabrano, kartica obaveštenja o ponudi + link u Moje kuhinje, Novi projekat bez AI taba, Slika za ponudu bez Kvaliteta.

## 2026-12-02 · Projekti — follow-up

> Projekti (Kartice i Tabela) su napravljeni po tvom dizajnu. Jedno dodato: **brisanje projekta** (korpa u dnu kartice i u
> redu tabele, otvara dijalog sa lozinkom) — u dizajnu ga nema, a funkcija postoji. Predloži gde i kako da stoji.

## 2026-12-02 · Sidebar resize — DONE in code at the user's request (Splitter on the left edge, 200 px … 50 % of the screen, pref `kroj.editorLibW`); Claude Design may refine

> Desni sidebar u editorima (Biblioteka, Izvoz, Izgled za kupca…) treba da može da se **razvuče mišem** (ručica na levoj
> ivici, kao „Širina podešavanja“ u Konfiguratoru), **najviše do 50 % širine ekrana**; širina se pamti. Nacrtaj ručicu i
> kako izgleda biblioteka kad je široka (više elemenata u redu).

## 2026-12-02 · Prostor — bottom of the plan smaller — DONE in code at the user's request (legend strip, Provera, zoom: 26 px high)

> Na 2D planu (Prostor) dole: zum (− 72 % + Uklopi), traka legende (Visoki · Radna ploča · …) i dugme „Sve je u redu“ /
> „N upozorenja“ su **preveliki** — smanji ih (niže, sitniji tekst i ikonice), da manje zauzimaju crtež.

## 2026-12-02 · Prostor — selected-element panel (DONE in code: full plan height, sidebar width, over X/Y and zoom) and the name „Elementi“ (WAITING)

> 1. Kad se na 2D planu izabere element, panel sa njegovim merama (sada plutajuća kartica desno na crtežu) neka bude **preko
>    cele visine prikaza, širok kao desni sidebar**, i neka prelazi i preko menija za zum (dole desno).
> 2. Desni sidebar „Biblioteka“ se zove **„Elementi“** (naslov, dugmad suzi / proširi, tooltipovi).

## 2026-12-02 · Icons of the tool rails — DONE in Claude Design 12:10 (board `Ikonice`, paths `design/src/icons/icons.json`; rails of Main, MainTehnicki, Pogled3D, Nacrti, Zid use them)

Found in code (the rails were built from `design/EDITOR_LAYOUT.md` with our own placeholder icons): in the 3D rail five
icons are nearly the same isometric cube — Tehnički, Realni (cube + one line), Puno, Providno (cube + one line) and
Izometrija; Odozgo (3D) and Odozgo · otvaranje (Nacrti) are similar squares with a corner; Tehnički / Realni on the 2D
plan differ from the 3D ones. Instalacije (3D) and Instalacije kroz korpus (Zid) share the plug icon (same meaning — fine).

### Prompt (paste into Claude Design)

> **Ikonice za trake alata** (Prostor, 3D, Nacrti, Pogled na zid — `design/EDITOR_LAYOUT.md`). Napravi jedan **set ikonica**
> u Kroj stilu (24 × 24, linija 1,75–2 px, zaobljeni krajevi, kao lucide; jedna boja = `currentColor`, radi i na tamnom
> aktivnom dugmetu), tako da se **svaka ikonica razlikuje na prvi pogled** — sad su u 3D traci Tehnički, Realni, Puno,
> Providno i Izometrija skoro ista kocka.
>
> Potrebne ikonice (tooltip ostaje pun naziv):
> - **Vrsta prikaza** (isti par u 2D i 3D): Tehnički (linije / kote) · Realni (materijal, senka).
> - **3D način**: Puno · Providno · Instalacije · Dan · Veče.
> - **3D kamera**: Pogled spreda · Odozgo · Izometrija — tri jasno različita ugla gledanja.
> - **3D izvoz**: Snimak PNG · Slika za ponudu.
> - **Nacrti**: Spreda (po zidu) · Odozgo · otvaranje · Radne ploče · Prezentacija · Kombinovano · Tehnički · Brojevi · Kote ·
>   Smer otvaranja · Instalacije · Štampaj · PDF A3.
> - **Prostor (2D)**: Izaberi · Crtaj zidove · Prilagođeni element · Poništi · Mreža 5 cm · Pravi uglovi · Gornji elementi ·
>   Legenda · Kote i prolazi · Odstupanja ×20 · pomoć.
> - **Zid**: Nazad na plan · Fronte · Instalacije kroz korpus · Dodaj vodu · Dodaj struju · Dodaj gas.
>
> Ista stvar = ista ikonica u svim ekranima (Tehnički / Realni, Instalacije, Odozgo). Daj ih kao SVG putanje (ili jedan
> `icons` list u referenci) da se prenesu 1:1, i pokaži sve na jednoj tabli sa nazivima, u normalnom i aktivnom stanju.

## 2026-12-02 · Elementi — list of units in a left rail, no top bar — DONE in Claude Design 12:35, built in the app 2026-12-02 (`Element`, `ElementMnogo`; save icon also in `Konfigurator`)

Today (ElementPage.tsx): a white bar under the project bar with „Elementi:“ + one button per unit (D1 … G5, green ✓ =
construction confirmed, dark = open), then „Otvori u konfiguratoru“ and „Sačuvaj kao šablon“ on the right.

### Prompt (paste into Claude Design)

> Ekran **Elementi** (pregled jednog elementa, referenca `design/screens/` za element) po istom rasporedu kao ostali
> editori (`design/EDITOR_LAYOUT.md`): **gornja traka „Elementi: D1 D2 … · Otvori u konfiguratoru · Sačuvaj kao šablon“
> se izbacuje.**
> - **Lista elemenata ide u uski sidebar levo**, kao traka alata u Prostoru / 3D / Nacrtima (ista širina i stil): jedan
>   element u redu (oznaka D1, G1, V1 …; otvoren = tamno, potvrđena konstrukcija = svetlo zeleno sa ✓, tooltip „Konstrukcija
>   potvrđena“ / „Čeka potvrdu konstrukcije“). Grupisano po sloju (donji, gornji, visoki) ako pomaže.
> - **Akcije u istu traku** kao ikonice sa tooltipom (iz seta Ikonice): Otvori u konfiguratoru, Sačuvaj kao šablon —
>   **Sačuvaj kao šablon = ikonica „save“ (disketa)** sa tooltipom „Sačuvaj kao šablon“; ista ikonica i u Konfiguratoru.
> - **Kad ne stane sve** (mnogo elemenata ili nizak ekran): lista se skroluje, ili poslednje mesto postaje dugme „…“
>   (Još) koje otvara meni sa ostalim elementima / akcijama. Predloži šta je bolje i nacrtaj oba stanja (malo i mnogo
>   elemenata, npr. 6 i 25).
> - Desno ostaje kao sada: crtež / 3D i podešavanja elementa.

## 2026-12-02 · Fronts in two (or more) decors — DONE in design and in code 2026-12-02 (references Pogled3D, Pogled3DDvaDekora, FronteDekori; spec: docs/3D.md „Fronte u više dekora“)

Today „Izgled za kupca“ → Fronte has one row of swatches and changes every front at once.

### Prompt (paste into Claude Design)

> **Fronte u više dekora.** Kuhinja može imati fronte u 2 (ili više) dekora — najčešće donji + visoki u jednom, gornji u
> drugom. Nacrtaj:
> - U „Izgled za kupca“ (3D) → Fronte: izbor **Jedan dekor / Kombinacija**; kod kombinacije po red kvadratića za svaku
>   grupu (Donji · Gornji · Visoki), sa „+“ kao danas, i gotove kombinacije kao jedan klik.
> - Na izabranom elementu (Prostor, Izabrano / Konfigurator): „Dekor fronte“ sa opcijom „Kao grupa“ ili sopstveni dekor.
> - Krojna lista i ponuda: fronte grupisane po dekoru (dva reda „Fronte — W980“, „Fronte — H1145“), svaka sa svojim m² i cenom.
> - Stanja: jedan dekor (kao danas), dva dekora, tri dekora.


## 2026-12-02 · Elementi — redraw `Element` / `ElementMnogo` to match the app — DONE in design 2026-12-02 (references Element, ElementMnogo, ElementStanja; source design/src/element/v2.py)

The app is ahead of the references: actions in the card header, Potvrdi out of the project bar, Dekor fronte with ◆,
corner / drawer fields, „Poleđina“. Code is done; only the references need redrawing (visual test Element stays skipped
until then).

### Prompt (paste into Claude Design)

> **Ekran Elementi — osveži reference `Element` i `ElementMnogo` prema aplikaciji.** Raspored ostaje (leva traka sa
> elementima, levo podešavanja, desno kartica „Konstrukcija“ sa Crtež / 3D); menja se sledeće:
>
> **1. Leva traka = samo elementi.** Grupe Donji · Visoki · Gornji, dugmad D1, G1, V1 … (otvoren = tamno, potvrđena
> konstrukcija = svetlo zeleno sa ✓, tooltip „D1 — konstrukcija potvrđena“ / „D1 — čeka potvrdu konstrukcije“). Akcija
> više nema na dnu trake. Element sa sopstvenim dekorom fronte ima oznaku **„G1 ◆“** (i u traci).
>
> **2. Akcije u zaglavlju kartice „Konstrukcija“, levo od Crtež / 3D** — tri ikonice istog izgleda (36 px, outline sa
> okvirom, tooltip):
> - **Otvori u konfiguratoru** (ikonica `konfigurator` iz seta Ikonice) — na svakom elementu; za front mašine za sudove i
>   filer siva, tooltip „Otvori u konfiguratoru — ne može za filer; mere menjaš ovde, u „Mere i vrsta““.
> - **Sačuvaj kao šablon** (disketa, `sacuvaj`).
> - **Potvrdi konstrukciju** (krug sa ✓): zeleni okvir = treba potvrditi („Potvrdi konstrukciju D2“), puno zeleno =
>   potvrđeno („D2 potvrđen“, klik poništava). Ovo dugme **više nije u traci projekta** (tamo ostaju Pregledano / Proverena /
>   Poslata kupcu za druge korake).
>
> **3. „Mere i vrsta“ — polja koja reference nemaju:**
> - **Dekor fronte** (umesto ranijeg izbora „Fronte“): prva opcija „Kao grupa · Donji — Hrast prirodni“, pa sve ploče.
>   Kad element ima svoj dekor: značka „◆ sopstveni dekor“ i red pomoći „Ovaj element ima svoj dekor; promena dekora
>   grupe ga ne menja“; inače „Prati dekor grupe Donji“.
> - **Slepi deo (ugao)** / **Slepi deo (gornji ugaoni)** za ugaone elemente, sa najmanjom merom ispod („najmanje 628 mm“).
> - Za element sa fiokama: **Klizač fioke (cela kuhinja)** i **Rezerva dubine iza klizača (mm)**, sa redom
>   „GTV Versalite H45 500 mm · sanduk 554 × 490 spolja, 522 unutra“.
> - Gornji element: **Dubina** i **Od poda (donja ivica)**.
>
> **4. Nazivi:** „Leđa“ → **„Poleđina“** svuda (krojna lista elementa, pravila, crtež).
>
> **Stanja za nacrtati:** `Element` = D2 (nepotvrđen, prati grupu); `ElementMnogo` = 25 elemenata, otvoren G1 sa
> sopstvenim dekorom (◆, potvrđen); plus mali isečak: D3 (front MSS) sa sivom ikonicom konfiguratora i otvorenim
> tooltipom, i ugaoni D1 sa poljem Slepi deo.

## 2026-12-02 · 3D Izgled — Korpus za ceo projekat, ploče samo iz kataloga radionice — DONE in design 2026-12-02 (references Pogled3DKatalog, Pogled3DPrazanKatalog; source design/src/katalog3d/gen.py) — IMPLEMENTED 2026-12-02 (43eeb86)

The user asked where the carcass board is chosen: today only per unit (Element → Korpus, Konfigurator → 5 · Materijali).
Code already done (no layout change): those fields and 3D Fronte / Radna ploča list only the workshop's catalogue boards
(one per decor + thickness, tooltip „Dobavljač: …“), empty catalogue → link to Katalog i cene → Ploče, the app's palette
and ready combinations hidden for workshops. Missing: one place to set the carcass for every unit, and references for the
catalogue state.

### Prompt (paste into Claude Design)

> **Pogled 3D → panel „Izgled za kupca“ — dodaj „Korpus“ i nacrtaj stanje sa pločama iz kataloga radionice.**
> Raspored panela ostaje (Fronte, Radna ploča, Aparati…, Zid, Pod); menja se sledeće:
>
> **1. Nova grupa „Korpus“, odmah ispod „Fronte“** (isti izgled kao Fronte u režimu „Jedan dekor“): naslov „Korpus“ levo,
> desno sivo „Iverica 18 bela W10300 · svi elementi“; ispod red kvadratića (36 px) sa pločama iz kataloga (iverica i MDF,
> ≥ 16 mm, bez radnih ploča i poleđina) i „+“ sa tooltipom „Sve ploče iz kataloga“. Klik menja korpus **svih elemenata**;
> element kome je korpus promenjen pojedinačno (Element → Korpus) zadržava svoj — ispod reda sitno: „2 elementa imaju
> svoj korpus (Element → Korpus)“. Tooltip kvadratića: naziv u prvom redu, „Dobavljači: Pinoles, Kastor“ u drugom.
>
> **2. Fronte i Radna ploča = ploče iz kataloga** (radionica je prijavljena): kvadratići su slike ploča iz kataloga, isti
> tooltip sa dobavljačima; **nema** gotovih kombinacija ni EGGER / Kronospan palete. Prozor „+“ („Dekori fronti“ /
> „Dekori radnih ploča“) grupiše po proizvođaču, ispod naziva šifra dekora i debljina.
>
> **3. Prazan katalog:** u Fronte / Korpus / Radna ploča umesto kvadratića red teksta „U katalogu još nema ploča —
> Katalog i cene → Ploče“ (link).
>
> **Stanja za nacrtati:** `Pogled3DKatalog` = primer kuhinje, katalog sa 6 ploča (Kastor i Pinoles; jedna ploča kod oba),
> otvoren tooltip na kvadratiću Korpusa; mali isečak praznog kataloga.

## 2026-12-02 · Katalog i cene → Ploče: pictures of different sizes — DONE in design 2026-12-02 (user asked Claude Design directly) — IMPLEMENTED 2026-12-02 (43eeb86)

Reference `KatalogPloceSlike`, rule in docs/ADMIN_KATALOG.md §7 „Same frame for every picture“.

## 2026-12-04 · Prostor: Svojstva izabranog vs Biblioteka, narrower closed Biblioteka — DONE in design 2026-12-04 (user asked Claude Design directly) — IMPLEMENTED 2026-12-04

References `MainIzabrano`, `MainBibliotekaUska` (+ Main / MainTehnicki updated); source design/src/sidebar2d/gen.py; task in PROGRESS.

## 2026-12-04 · Rename project and customer: pencil, Otkaži / Sačuvaj, no autosave, no empty name — DONE in design 2026-12-04 (user asked Claude Design directly) — IMPLEMENTED 2026-12-04

References `ProjekatNazivOlovka`, `ProjekatNaziv`, `ProjekatNazivPrazan`; source design/src/projekti/naziv.py; task in PROGRESS.

## 2026-12-04 · For Claude Design to follow (done in code at the user's request)

- 3D Izgled → Fronte → Kombinacija and Korpus → Po grupama: row order is now **Donji, Visoki, Gornji, Iznad** (user: "da ide Donji Visoki Gornji pa tek onda Iznad"). References Pogled3DIznad, Pogled3DDvaDekora, Pogled3DKatalog still show Donji, Gornji, Visoki.
- 3D Izgled → Zid: 10 colours (Bela, Topla bela, Kredasto bela, Svetlo siva, Bež, Kadulja, Maslinasta, Plavosiva, Terakota, Grafit); Pod: + „Beli pod“, „Beli parket“ (user: "pod belo i zid belo kao osnovno"). Check the swatch rows still read well with 10 wall swatches.

## 2026-12-04 · Poređenje pilana — split the order per board between suppliers — WAITING FOR CLAUDE DESIGN

User: "kad se uporede cene, treba mogućnost da se exportuje krojna lista onoga što želim za jednog dobavljača, a neka iverica koja nam je jeftinija kod drugog, da exportujemo samo tu vrstu za tog drugog od iste kuhinje".

Today „Najbolja kombinacija“ only splits *sheets + cutting + edging* vs *worktops* between two firms. Wanted: per board (material) of the kitchen, choose the supplier, and send each supplier only its part of the cut list.

Please draw on Poređenje (`design/screens/Poredjenje*`), example Kuhinja Petrović with 3 firms:
- A block „Podela po pločama“ (under the comparison table or in place of today's „Najbolja kombinacija“ card): one row per board of the kitchen (e.g. Iverica 18 W980 bela — korpus, Iverica 18 U708 — fronte, HDF 3 — poleđina, Radne ploče): sheets count, the price of that board *with its cutting and edging* at each firm (cheapest marked), and the chosen firm (a Select, preselected = cheapest; „—“ where the firm has no price).
- Under it: one line per firm that got something: „[PILANA B] · Iverica 18 U708 · 2 ploče · 24.300 RSD“ with its own send buttons (E-pošta / Viber / Preuzmi), like the send box on Krojna lista. Total of the split vs the best single firm, and a note that each firm adds its delivery.
- What each firm receives: only the parts of its boards (CSV for the saw program, Excel, PDF), with the edging of those parts; worktops only to the firm chosen for them; hardware never (okovar is separate).
- Order reference: files and e-mails for saw shops carry „Nalog XXXXXX“ instead of the project / customer name (done in code 2026-12-04, user: "ovde ne smeju da postoje informacije o klijentu"). Show that reference somewhere the workshop sees it (Krojna lista send box, the split lines), so they can match a delivery to the kitchen.
- Empty states: a firm without a price for a board, only one firm, no catalogue suppliers yet.

Rule 7: the choice per board is stored with the project on the server; Poređenje totals, the split files and the cut list must agree (engine test: Petrović split W980 at A, U708 at B → each file holds only its parts, sheets and edge metres add up to the whole cut list).

## 2026-12-04 · Krojna lista — export settings: choose sections, boards and table columns — DONE in design 2026-12-04 (references KrojnaLista, KrojnaListaIzvoz, KrojnaListaIzvozPrazno; source design/src/izvoz/gen.py) — IMPLEMENTED 2026-12-04

User: "mora takođe da ima podešavanje za export da mogu da se izbace neke kolone iz tabele ukoliko želimo, takođe i cela sekcija, recimo radne ploče, možemo da exportujemo samo jednu vrstu iverice ukoliko želimo, ili samo radne ploče, ili samo okov. To mora da postoji ili kao dialog koji iskoči sa checkbox-ovima pa da biramo".

Today the send box on Krojna lista (`Pošalji narudžbinu`) has four „Šta šaljem“ checkboxes (Krojna lista + kantovanje / Radne ploče sa izrezima / Okov i repro materijal / Nalepnice za delove). Wanted: finer choice before the files are made.

Please draw on Krojna lista (`design/screens/KrojnaLista*`), example Kuhinja Petrović, a dialog „Podešavanje izvoza“ (shadcn Dialog with checkboxes), opened from the send box (e.g. a link/button „Podesi izvoz…“ under „Šta šaljem“, and a short summary of the current choice there, e.g. „2 od 4 ploče · bez kolone Boja kanta“):
- **Sekcije:** Delove po pločama · Kant za naručivanje · Radne ploče · Okov i repro materijal · Nalepnice. Any one alone is valid (e.g. only Radne ploče, only Okov).
- **Ploče:** one checkbox per board of the kitchen (Iverica 18 W980 bela, Iverica 18 U708, HDF 3 bela…) with sheets / pieces count; only the ticked boards go into the parts tables, the CSV, the edging totals and the labels. „Sve / Nijedna“.
- **Kolone u tabeli delova** (PDF and Excel): Br., Deo, Elementi, Kom, Dužina, Širina, Kant, Boja kanta, Za sečenje, Napomena — each can be turned off; Deo, Kom, Dužina, Širina stay on (disabled, with a tip why). Say whether the CSV for the saw program keeps its fixed columns (our proposal: yes, the saw program needs them; the note in the dialog says so).
- Footer: what will be produced (file list with names, e.g. krojna-lista-nalog-hasvs8.pdf / .xlsx / .csv, nalepnice-nalog-hasvs8.pdf), Otkaži / Sačuvaj; „Vrati podrazumevano“. Nothing ticked → Sačuvaj disabled with the message.
- Is the choice remembered per project (our proposal: yes, stored with the project, so sending again gives the same files), or per workshop for columns?
- Relation to „Poređenje pilana — split the order per board“ above: that split should reuse the same board choice (one supplier gets W980 only, the other U708 only), so please draw them consistently.

Rule 7: whatever is left out must be left out the same way in CSV, Excel, PDF and labels; totals (sheets, edge metres, pieces) in the files must match the boards that were ticked.

## 2026-12-04 · Ugaoni L element („Г“) — library, element page, plan, 3D, wall view — DONE in design 2026-12-04 (reference UgaoniL; source design/src/ugaonil/gen.py) (construction agreed, see docs/KONSTRUKCIJA.md; user 2026-12-04: wait for the design, no code before)

User: "među ovim donjim elementima mora da postoji i ugaoni element koji je iscela ugao, kao u ćirilično Г slovo. znači to je jedan ugaoni element koji ima dva krila gde se oba izvlače sa šarkom krilo na krilo" (picture: L carcass, one L shelf, two doors joined with bi-fold hinges, the outer one hinged to the side). Construction proposal: docs/KONSTRUKCIJA.md „Ugaoni L element“ — default 900 × 900, depth 560, bottom and shelf one L piece, 2 hinges 170° + 2 bi-fold hinges.

Please draw, with the example Kuhinja Petrović where D1 (today a blind corner 1100) is replaced by an L corner 900 × 900:
- **Prostor → Biblioteka → Donji elementi** (user 2026-12-04: „mora da se pojavi tako ugaoni sa ikonicom u donjim elementima, default da se doda“ — shown by default, not something to switch on in Admin → Biblioteka): a new card „Ugaoni L (Г)“ next to „Ugaoni“ (blind), with its own icon / small picture (top view L with the two doors folded); drag onto a corner of two walls — what happens when it is dropped away from a corner (hint text).
- **Tlocrt (2D):** the L outline on both walls, the two doors along the inner L, the folding symbol (outer door's arc + the second door folded onto it), the label D1, dimension chains for both arms.
- **Pogled na zid (A and B):** the arm on each wall with its door; the other arm seen in section at the corner.
- **3D:** the L carcass with both doors (closed, and how „otvori fronte“ shows them folded).
- **Element page** (`design/screens/Element*`): fields Krak A, Krak B (default 900 each), Dubina, Visina, Broj fahova (1), Strana šarki (which door is hinged to the side: at the end of arm A or of arm B), the front drawing for the L (both doors unfolded side by side with the fold line), the parts list as in KONSTRUKCIJA (L bottom / shelf marked „L izrez“).
- **Krojna lista:** how an L piece is shown (one line: „Dno (L) 882 × 882 · L izrez 322 × 322“ or a small L icon) — PDF / CSV get the same note.
- **Brzi start:** for L and U kitchens, a choice of corner unit „Ugaoni sa slepim delom“ / „Ugaoni L (Г)“.
- Empty / error states: arm shorter than depth + 300 (doors too narrow), L on a wall without a corner.

Rule 7: the L unit reaches cut list (L pieces with the cutout), edging, hardware (hinges 170°, bi-fold hinges, 6 legs), the quote and Poređenje, and is stored with the project.

## 2026-12-15 · Site home: one screen per step (50 / 50), always Prijava / Registracija, phone — ON HOLD 2026-12-15 (user did not like it, "neka za sada"; drafts only, do not build)

References `Pocetna`, `PocetnaPrijavljen`, `PocetnaMobil`, `PocetnaMobilElementi`; source design/src/pocetna/v2.py; task in PROGRESS. Inspiracija / Za stolare / Kuhinja boards stay on the canvas as history but are no longer linked from the site.

## 2026-12-15 · Soft styleguide („meki stil“) for the site home — ON HOLD 2026-12-15 (user did not like it, "neka za sada"; drafts only, do not build)

Reference `StilMeko` + `Pocetna*`; tokens design/src/stil/soft.css, skin design/src/stil/pocetna_skin.css. Open question for the user: the whole app in this style too?
