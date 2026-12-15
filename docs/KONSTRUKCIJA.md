# Pravila konstrukcije (engine)

Sve mere u mm. `t` = debljina korpusa (18), `W` = širina elementa, `H` = visina korpusa, `D` = dubina korpusa.
Pravila su podrazumevana pravila radionice i moraju biti podesiva (`ConstructionRules`).

## Podrazumevana pravila
| Pravilo | Vrednost |
|---|---|
| Korpus | iverica 18, dno IZMEĐU bokova |
| Leđa | HDF 3 nabijena: `(W − 4) × (H − 4)` |
| Fuga fronti | 3 mm (između i po obodu: fronta = otvor − 3) |
| Kant korpusa | običan kant 0,8 (nije ABS; korisnik 2026-11-20) samo prednja (duža vidljiva) ivica → `1D`; **boja = dekor ploče korpusa** (korisnik 2026-12-03: „korpus treba da prati boju korpusa“) — W980 → kant „W980“, grafit U961 → „U961“; svaka ploča korpusa svoj kant u krojnoj listi, CSV pilani i ponudi (engine `carcassEdgeFor`) |
| Kant fronti | ABS 2 sve 4 ivice → `2D 2K`; boja = dekor fronte (`frontEdgeFor`, 2026-12-02). Radna ploča je posebno (nije kant korpusa ni fronte) |
| Mera za sečenje | gotova − debljina kanta po ivici, samo za kant ≥ 1 mm |
| Spoj | tipl 8×35 + konfirmat 7×50 |

## Donji element (`base`)
| Deo | Kom | Dužina × Širina | Kant |
|---|---|---|---|
| Bok | 2 | `H × D` | 1D 0,8 |
| Dno | 1 | `(W − 2t) × D` | 1D 0,8 |
| Vezna letva | 2 (prednja + zadnja) | `(W − 2t) × 100` | 1D 0,8 |
| Polica | n | `(W − 2t) × (D − 20)` | 1D 0,8 |
| Leđa | 1 | `(W − 4) × (H − 4)` HDF | — |
| Vrata | 1 ili 2 | 1: `(H − 4) × (W − 3)`; 2: `(H − 4) × floor((W − 6) / 2)` | 2D 2K 2 |

Primer D2 (sudopera, W 800, H 720, D 560, 2 vrata, bez police):
- Bok 2 × 720×560, Dno 1 × 764×560, Vezna letva 2 × 764×100, Leđa 1 × 796×716 (izrez za V+O), Vrata 2 × 716×397 (za sečenje 712×393).

Varijante:
- `sink`: bez police; izrez u leđima ako su instalacije iza.
- `drawer` (fiokar): fronte fioka po zadatim visinama (npr. 176/266/266 za H 720) + **sanduk fioke i klizači** po izabranom klizaču (vidi „Fioke i klizači“ ispod; izmena 2026-11-25).
- `oven` (rerna): **2 vezna komada** (izmena 2026-11-25, korisnik: „stavi 2“; ranije 1): zadnji položen, **prednji uspravno** (na kant, odmah iza fronte, 100 visine), da izrez ploče za kuvanje ostane slobodan; mera u krojnoj listi ista (`iw × 100`). Bez leđa (ventilacija, priključci), fronta fioke ispod rerne. Standard (EN 1116 / ISO 3055) ovo ne propisuje — radionička odluka.
- `corner-blind`: vidi „Ugaoni elementi“ ispod (slepi deo, maska, strana). Slepi deo ostaje prazan (bez slepe ploče). Uz krilo idu 2 **stubića** `(H − 2t) × 100` od materijala korpusa (širina veznog komada): stoje na podu, gore se šrafe u vezni komad, i šrafljeni jedan u drugi čine „L“ profil na koji naleže krilo: **unutrašnji** ide upravno u element odmah ispod ivice krila (od slepog dela `b` do `b + t`), kantom napred — krilo udara u taj kant; **spoljni** stoji napred, paralelno sa frontom (`b − 100` do `b`), šrafljen u bok unutrašnjeg, i zatvara prazninu prema slepom delu (korisnik 2026-11-25). Krilo na slobodnom delu `W − slepi deo − 3`. (Izmena 2026-11-19, po radioničkoj praksi korisnika.)
- `appliance-front` (MSP): samo fronta `(H − 4) × (W − 3)`.
- `filler`: jedna traka `(H − 4) × (W − 4)` od materijala fronti.

## Ugaoni L element (`corner-l`, „Г“) — dogovoreno 2026-12-04, dizajn `UgaoniL`, engine `packages/engine/src/cornerL.ts`
Korisnik 2026-12-04: „među donjim elementima mora da postoji i ugaoni element koji je iscela ugao, kao ćirilično Г … jedan ugaoni element koji ima dva krila gde se oba izvlače sa šarkom krilo na krilo“ (slika: L korpus, 1 fah, 2 krila spojena šarkama, 6 nogica).
Odluke korisnika: **pod i fah = jedan L komad**; podrazumevano **900 × 900**; okov **2 šarke 170° + 2 šarke krilo na krilo**.

Standard: EN 1116 / ISO 3055 ne propisuju ugaone elemente (samo visinu, dubinu i module širine). Katalozi: 880 × 880, **900 × 900** (najčešće), 925, 1000 × 1000; krila oko 285–340; okov: šarka 155° ili 170° na stranicu + šarka za preklopna krila (60° / 135°) između krila (Blum, Amerock).

Mere: `A` = krak duž zida A (od ugla), `B` = krak duž zida B, `D` = dubina oba kraka, `H`, `t` kao gore. Ugao zidova je zadnji ugao elementa.
| Deo | Kom | Dužina × Širina | Kant | Napomena |
|---|---|---|---|---|
| Bok | 2 | `H × D` | 1D 0,8 | na kraju svakog kraka |
| Dno (L) | 1 | `(A − t) × (B − t)` | 0,8 na dve unutrašnje prednje ivice: `A − t − D` i `B − t − D` | L izrez `(A − t − D) × (B − t − D)`, krak `D`; u krojnoj listi napomena „L — izrez …“ |
| Plafon (L) | 1 | isto kao Pod (L): `(A − t) × (B − t)` (podrazumevano „između“), izrez `(A − t − D) × (B − t − D)` | 0,8 na dve ivice izreza | **korisnik 2026-12-04: gore nema veznih komada, nego plafon kao pod** |
| Fah (L) | n (1) | `(A − t) × (B − t)` | kao dno | krak `D − 20`, izrez `(A − t − D + 20) × (B − t − D + 20)` |
| Leđa | 2 | `(A − 2) × (H − 4)` i `(B − 5) × (H − 4)` HDF | — | sudaraju se u uglu |
| Krilo uz bok (šarke 170°) | 1 | `(H − 4) × (A − D − 3)` | 2D 2K 2 | 900 / 560 → 337 |
| Krilo na krilo | 1 | `(H − 4) × (B − D − t_f − 3)` | 2D 2K 2 | iza debljine prvog krila; 900 / 560 → 319 |

Okov: 2 × šarka 170° (krilo uz bok), 2 × šarka krilo na krilo, 1 ručka (na slobodnom krilu), **6 nogica** (dva kraja po 2, unutrašnji ugao 1, zadnji ugao 1), tipl / konfirmat kao korpus. Sokla prati unutrašnji L (pravilo unutrašnjeg ugla za soklu ispod).
**U engine-u (2026-12-04):** `Element.width` = krak A (zid elementa), `armB` = krak B (drugi zid tog ugla, podrazumevano 900), `sideDoor` = krak sa krilom uz bok ('A'). Nazivi u krojnoj listi po radionici: Stranica, Pod (L), Plafon (L), Fah (L), Poleđina, Krilo uz bok, Krilo na krilo. L komad = jedan red pune mere sa napomenom „L — izrez a × b“ i kantom „0,8 na izrezu“ (kant ide na dve ivice izreza, `Part.lCut`). Okov: `l-sarka-170` (uloga cene `hinge170Set`), `l-sarka-preklop` (`hingeFold`), 1 ručka na krilu na krilo, 6 nogica. Krak B je „duh“ na drugom zidu (`lGhost`, od dubine kraka A do kraja kraka B): radna ploča (ugaoni spoj), sokla (prati unutrašnji L) i preklapanje sa elementima drugog zida ga vide. Provera: „Ugaoni L nije u uglu“.
Krilo uz bok je na kraju kraka **dalje od ugla** (podrazumevano krak A, prebacuje se kao strana šarki). Radna ploča: ugaoni spoj kao i do sada.
**Potvrđeno (korisnik 2026-12-04):** gore **Plafon (L)** kao pod, bez veznih letvi (prvobitno 2 prednje + 2 zadnje, korisnik promenio istog dana); kod „pod ispod“ plafon ide preko stranica, stranica kraća za 2t; šrafovi: pod i plafon u obe stranice. Leđa = 2 HDF komada sudarena u uglu, 6 nogica. **Fuga krila 3 mm** (korisnik: „proveri … šta je najčešće“): proizvođači ne daju jednu planiranu fugu za šarku krilo na krilo, nego opseg podešavanja (Blum 79T8500 / 79T8530: fuga F +7,2 / −4,2 mm, fronte 15–23 mm, uz šarku 155° ili 170° na istom krilu; Hettich Sensys 9930 za preklopna krila: 50° / 65°, fronte 15–21 mm, a Hettich planira fugu krila od 3 mm), pa važi fuga radionice 3 mm kao kod ostalih fronti; šarka je podesiva ako treba više. Pravila su dogovorena; element čeka dizajn.

## Gornji element (`wall`), D = 320

### Ugaoni L gornji („Г“, `wall` + `armB`) — korisnik 2026-12-08
Ista konstrukcija kao donji Ugaoni L (`cornerL.ts`, `isL`): pod, plafon i fah su po jedan L komad, 2 poleđine koje se sudaraju u uglu, 2 krila krilo na krilo (2 šarke 170° + 2 šarke krilo na krilo), 1 ručka na slobodnom krilu. Razlike: to je gornji element (kačenje, „Od poda“, sloj gornjih, bez nogica i sokle, bez radne ploče), podrazumevano **600 × 600**, dubina i visina iz preseta (320 × 720); okov za kačenje **2 para vešaljki** (po jedan na svakom zidu); upozorenje za kratak krak kad je krak < dubina + **250** (600 ≥ 570; krilo ispod ~230). Petrović G1 kao L 600 × 600: Pod / Plafon (L) 582 × 582 izrez 262 × 262, Fah (L) 582 × 582 izrez 282 × 282 · krak 300, poleđine 598 i 595 × 716, krila 277 (uz bok) i 259 (krilo na krilo). Samo u ugao (kao donji L): „Ugaoni L gornji nije u uglu“. Biblioteka → Gornji, kartica „Ugaoni L gornji (Г)“ odmah posle „Ugaoni gornji“. Bez posebne reference u `design/` (korisnik: isti crtež kao UgaoniL).
| Deo | Kom | Mera | Kant |
|---|---|---|---|
| Bok | 2 | `H × D` | 1D 0,8 |
| Dno / vrh | 2 | `(W − 2t) × D` | 1D 0,8 |
| Polica | n | `(W − 2t) × (D − 20)` | 1D 0,8 |
| Leđa | 1 | `(W − 4) × (H − 4)` | — |
| Vrata | 1 | `(H − 4) × (W − 3)` | 2D 2K 2 |

**Element iznad (korisnik 2026-12-01: „element na element, do plafona“):** drugi gornji element postavljen na gornji ispod sebe — **poseban korpus** (montira se na donji), iste širine, dubine i materijala, visina od vrha donjeg do plafona / kosine, jedna fronta **klapna** (red `lift`: „Fronta kip“ + „Mehanizam za kip krilo“ u okovu i ceni), bez polica. Engine `stackAbove(project, lower, id)`; nema ga kad ostaje manje od 200 mm do plafona. **Vezan je za donji** (`Element.on`, korisnik 2026-12-01: „visina treba da krene od elementa na koji se stavlja … da mu se smanji dužina“): posle svake izmene (`followStacks`, store) dno = vrh donjeg, a ako je išao do plafona i dalje ide do plafona (sopstvena izmena visine ima prednost); prati donji duž zida; širina sme da bude manja, ne veća od donjeg, i ostaje u njegovim granicama. Prevučen sa donjeg ili donji obrisan → veza se skida. Panel Izabrano: „Stoji na G…“, bez polja Od poda.

## Visoki element (`tall`) — primer frižider W 600, H 2070
Bok 2 × 2070×560; dno/vrh/pregrada 3 × 564×560; leđa gornjeg dela 596×366; vrata frižider 1696×597; gornja vrata 366×597.

## Redovi fronte (`Element.front`, katalog i Prilagođeni element) — pravila radionice (korisnik 2026-11-19)
Važe ista pravila kao gore (nazivi, kant, leđa, fioke i klizači); formule iz `design/Konfigurator.dc.html` (Dno, Veza gore, H − 3, kutija fioke) se **ne** koriste.
- Redovi idu odozgo nadole; red bez visine deli ostatak visine korpusa (prvi takav red dobija neparan mm).
- Fronta reda = visina reda − 4 (2 mm gore i dole), širina W − 3; 2 krila: 2 × ⌊(W − 6) / 2⌋. Isto kao frižider 1700 + 370 → 1696 + 366.
- Vrste: krilo, 2 krila, fioka (Fronta fioke + sanduk fioke + par klizača), aparat (niša, **bez fronte**), staklo (alu ram, okov), otvoreno (bez fronte), kip (Fronta kip + mehanizam), panel (fiksna fronta).
- **Visoki**: Stranica 2 × H × D, Pod / plafon 2, i **Srednja stranica** (pune dubine) na svakoj granici redova osim između dve fioke — dakle fiksna ploča ispod svakog aparata.
- **Donji / gornji**: fiksna Srednja stranica samo ispod niše aparata (ako niša nije donji red).
- **Poleđina** samo iza redova bez aparata (ventilacija): po jedna „Poleđina (deo)" za svaki neprekinut niz redova; visina = visina niza − isto umanjenje kao cela poleđina.
- Ručke i otvaranje: `docs/OTVARANJE.md` (profil skraćuje svaku frontu sa ručkom za 20; na pritisak menja šarke i fioke, dodaje potiskivače).

## Kant notacija
- `D` = duža ivica, `K` = kraća ivica. `1D` jedna duža, `2D 2K` sve četiri.
- Metraža kanta = Σ (dužine kantovanih ivica × kom), zbirno po tipu kanta, + 10% (podesivo).

## Okov — pravila brojanja
| Stavka | Pravilo |
|---|---|
| Šarka + montažna pločica | po vratima prema visini vrata: ≤ 900 → 2; ≤ 1600 → 3; ≤ 2000 → 4; > 2000 → 5. Fronta MSP i fioke → 0 |
| Nogice | 4 po donjem/visokom korpusu (ne za `appliance-front` i `filler`) |
| Klipse za soklu | 2 po korpusu sa nogicama |
| Nosač police | 4 po polici |
| Vešaljka za gornji | 1 par po gornjem elementu |
| Klizači za fioku | 1 par po fioci; vrsta = `rules.drawerSlide`, dužina po dubini korpusa (vidi „Fioke i klizači“; D 560 → 500) |
| Holšraf 4 × 50 (upušten) | 1 po rupi kroz ploču (vidi „Bušenje i spajanje — holšraf“): korpus kad je spoj `screw`, sanduk fioke uvek (D4: 16 po fioci) |
| Ručka | 1 po fronti, osim filera |
| Tipl 8×35 | 3 po kraju dna/vrha/pregrade, 2 po kraju vezne letve |
| Konfirmat 7×50 | 2 po kraju dna/vrha/pregrade, 1 po kraju vezne letve |
| Šraf 3,5×16 | šarka 2 + pločica 2 + nogica 4 |
| Klamerica za leđa | po nabijenim leđima: `floor(2 × (L + W) / 150)` (obim / 150 mm, naniže). D2 796×716 → 20; ceo primer → 150. Leđa u nut i upuštena: 0 |
| Aluminijumska podloga za sudoperu | 1 po elementu vrste `sink` |
| Sokla | zbir dužina komada sokle (vidi „Sokla“ ispod; primer: A 2708 + B 1890 = 4,598 m) |
| Zidna lajsna | dužine radnih ploča uz zid (primer: 3200 + 1200 = 4,4 m) + završeci |
| Spojnica radne ploče | 3 po spoju radnih ploča; silikon 1 tuba po radnoj ploči |

Provera D2: šarke 4, pločice 4, nogice 4, klipse 2, tipl 14, konfirmat 8, šraf 32, klamerice 20, alu podloga 1, ručke 2.
Ceo primer (`fixtures/kuhinja-petrovic.json` → `expected.hardware`): šarke 22, pločice 22, klizači 4 para (GTV Versalite H45 500), šraf 4 × 40 48, nogice 24, klipse 12, nosači police 24, vešaljke 4 para, ručke 15, holšraf 4 × 50 232 (spoj holšraf; tiplova i konfirmata nema), šrafovi 184, klamerice 150, alu podloga 1.

## Fioke i klizači (korisnik 2026-11-25: „kako misliš da je najbolje, samo dokumentuj sve“)
Ranije je fioka bila „Fioka komplet 500“ + samo dno `W − 74 × 476`. Sada se za svaku fioku računa **sanduk fioke** iz izabranog klizača.

**Standardi.** EN 1116:2018 i ISO 3055:2021 ne propisuju mere fioke — samo koordinacione mere kuhinje (širine elemenata, visina radne ploče, dubina radne ploče 600 / element ≥ 550, sokla ≥ 80, gornji 310–400). Izdržljivost klizača je EN 15338. Mere sanduka uvek dolaze iz tehničkog lista klizača → **spisak klizača sa odbijanjima** (`packages/engine/src/slides.ts`, `SLIDES`).

**Spisak u aplikaciji (korisnik 2026-11-25: „za one za koje ne znamo tačno, izbaci ih za sada, ostavi samo one za koje znamo tačno“):** samo GTV H45 — **Versalite sa usporivačem (podrazumevan)**, Ekonomik, Prestige — sva tri po tehničkom listu 3404170 i GTV dokumentaciji (12,7 ± 0,2 po strani → −25, DF = DK, korpus ≥ DK + 3). Izbačeni dok se ne pročita njihov tehnički list: Riex NB58, GTV Modern slide 3D, GTV Modern slide Pro P2O, GTV H45 push to open, Blum TANDEM plus. Otvaranje na pritisak zato za sada koristi izabrani klizač (stranica elementa upozorava). Tabela ispod je istorija istraživanja (šta se znalo o kom klizaču); kad stigne list, klizač se vraća u `SLIDES` sa brojevima sa lista.

**Spisak klizača** (polja: vrste, dužine NL, odbijanje po širini i dužini, uvlačenje dna, najdeblja stranica, usporivač, varijanta na pritisak, nosivost, izvor, `verified`):
| id | klizač | vrsta | NL (mm) | spoljna širina sanduka | dužina sanduka | dno uvučeno |
|---|---|---|---|---|---|---|
| `riex-nb58` (prvi izbor istog dana, pre GTV Versalite) | Riex NB58 slowmotion (Hranipex), H45, usporivač, 20–35 kg | kuglični (teleskopski) | 300–600 | LW − 26 (13 po strani; H45 standard 12,7) | NL | 0 |
| `gtv-modern-slide-3d` | GTV Modern slide 3D, usporivač, stranice 16–19 | skriveni (podgradni) | 300–500 | LW − 10 (unutra LW − 42 za 16 mm) | NL − 10 | 13 |
| `gtv-modern-slide-p2o` | GTV Modern slide Pro 3D P2O (na pritisak), stranice 16–19, 35 kg, sinhronizaciona šipka PB-SYNCHROP2O-PRO za šire fioke | skriveni | 250–600 | LW − 10 | NL − 10 | 13 |
| `blum-tandem-plus` | Blum TANDEM plus BLUMOTION, stranice 16 | skriveni | 250–600 | LW − 10 (unutra LW − 42) | NL − 10 | 13 |
| `gtv-h45-ekonomik` | GTV teleskopski H45 Ekonomik (3404170, Pinoles), **tehnički list pročitan** | kuglični | 250–700 | LW − 25 (list: 2 × 12,7 ± 0,2) | NL (DF = DK) | 0 |
| `gtv-versalite-h45` (**podrazumevan**, korisnik 2026-11-25: „uzmi kao primer“, PK-L-H45) | GTV Versalite H45, usporivač, pun izvlak, 30 kg | kuglični | 250–600 | LW − 25 (12,5 po strani) | NL | 0 |
| `gtv-h45-p2o` | GTV H45 push to open | kuglični | 300–500 | LW − 25 | NL | 0 |
| `gtv-prestige-h45` | GTV Prestige H45, bez usporivača | kuglični | 250–600 | LW − 25 | NL | 0 |

LW = svetla (unutrašnja) širina korpusa = W − 2 × debljina stranice.

**GTV tehnički list H45 Ekonomik (3404170, korisnik 2026-11-25):** ŠF = UŠ − 2 × 12,7 (± 0,2 po strani) → u celim mm −25 (12,5 je u toleranciji, 13 nije); standardna fioka DF = DK, korpus ≥ DK + 3 (`minDepthExtra`); unutrašnja fioka (iza fronte debljine X) ≥ DK + X + 3; šina 43,7 visoka (3D 44); prva rupa na stranici korpusa 37 od prednje ivice, dalje po šablonu 64 / 96 / 128 …; „za pravilan rad klizača, širina fioke ne bi smela da prelazi dužinu klizača“ — to važi i za običnu fioku 600 sa klizačem 500 (539 > 500), zato je to samo upozorenje na stranici elementa, ne napomena u krojnoj listi. Versalite (usporivač) je isti H45 sistem, pa važe isti brojevi.

**Istraživanje korisnika (2026-11-25, nalepljen tekst sa izvorima assets.gtv.com.pl, hranipex.com, d2.blum.com), šta je uneto:**
- GTV Versalite H45 (dok. 2020 str. 136–137) i Prestige H45 (str. 148–149): 12,7 ± 0,2 po strani, SKL = NL → **potvrđeni** (`verified: true`), isto kao list Ekonomik.
- Riex NB58: LW − 26, unutrašnja dubina ≥ NL + 4, šina 45,7, rupe za 500: 37 / 165 / 261 / 357 → uneto (`minDepthExtra: 4`, `railHeight: 46`), i dalje `verified: false` (tekst sam kaže „potrebna dodatna potvrda“).
- GTV Modern slide 3D: NL − 10, dubina ≥ NL + 5, stranica ≤ 19 → uneto `minDepthExtra: 5`. **Nije uneto** „LW − 49 / 24,5 po strani“: kod skrivenih klizača unutrašnja širina zavisi od debljine stranice, pa to nije bočni zazor — čeka PDF.
- GTV H45 push to open: 12,7 po strani je već tako. **Nije uneto** „dubina fioke NL + 8“ (fioka duža od klizača nema smisla; verovatno je to najmanja dubina korpusa) — čeka PDF.
- Modern slide Pro P2O (drugi nalepljen tekst): dužine 250–600, stranice 16–19, 35 kg, 60 000 ciklusa, podešavanje visina 0–3 / bočno ± 1,5 / dubina 0–3, opciona sinhronizaciona šipka, okov.rs 500 = 1649 RSD / par → uneto; mere za ugradnju i dalje nema (pravilo skrivenog klizača, nepotvrđeno). Blum: tabela najmanjih dubina je za američke dužine (229 / 305 / 381 / 457 / 533), ne za NL 250–600 — nije uneto.
- Rupe za montažu, zarezi pozadi, potiskivač: još nisu u modelu (kasnije polja u `SLIDES`, uz link na PDF). Pravilo „unutrašnja širina fioke = LW − 42, dužina = NL − 10, dno 13 mm“ je Blumovo (TANDEM uputstvo); GTV / KV / Hettich skriveni klizači ga prate. **`verified: false`** za GTV i Riex = odbijanja po vrsti klizača, ne iz njihovog tehničkog lista (PDF-ovi nisu bili čitljivi) — stranica elementa to piše ispod izbora; potvrditi iz lista i promeniti brojeve u `SLIDES` + `tools/make_fixture.py`. Riex NB58: Hranipex stranice daju visinu 45, usporivač, pun izvlak, dužine i nosivost, ali ne i mere za ugradnju (2D crtež je PDF) → 12,7 po strani je standard H45 klizača; zaokruženo na 13, jer manji zazor od 12,7 koči fioku. Izvori: okov.rs (dužine, nosivost), hranipex.com (Riex NB58), gtv.com.pl, Blum TANDEM uputstvo, Hettich Quadro (EB 12,5 za korpus 16, 10,5 za 18).

**Izbor.** `rules.drawerSlide` (cela kuhinja; podrazumevano `gtv-versalite-h45`), na stranici elementa „Klizač fioke (cela kuhinja)“ kad element ima fioke. Otvaranje na pritisak (docs/OTVARANJE.md) uzima varijantu klizača na pritisak (`push`; GTV Versalite i Riex NB58 → GTV H45 push to open, Riex varijanta na pritisak nije nađena). Radionički dodaci klizača i izbor po elementu: kasnije.

**Dužina klizača.** NL = najduži sa spiska ≤ dubina korpusa − **rezerva 60** i NL + `minDepthExtra` (3) ≤ dubina (`rules.drawerDepthReserve`; praksa korisnika „6 cm se odbija“: poleđina, cevi, usporivač → D 560 daje 500). Upuštena poleđina (inset18) oduzima još 18. Ako nijedan ne staje: najkraći + napomena „klizač … duži od korpusa — proveri“.

**Sanduk** (iverica 16 = materijal `drawerBottom`, debljina s iz materijala):
- **Stranica fioke** 2 po fioci: dužina = dužina sanduka, visina = visina fronte − 50, naniže na 10, najmanje 70 (skriveni: ~14 ispod + 7 iznad). Kant 0,8 na gornjoj dugoj ivici.
- **Prednja / zadnja strana fioke** 2 po fioci, između stranica, stoje na dnu: dužina = unutrašnja širina (spoljna − 2s), visina = visina stranice − uvlačenje dna − s. Kant 0,8 gore.
- **Pod fioke** 1 po fioci, između stranica, uvučen za uvlačenje dna: unutrašnja širina × dužina sanduka. Bez kanta.
- Visina fronte: kod `drawerFronts` = zadata visina, kod redova fronte = red − 4 (bez skraćenja za profil). Unutrašnje fioke (iza krila): visina sanduka 100 (privremeno).
- Delovi istih mera se spajaju (po visini sanduka). Spoj: šraf 4 × 40 (12 po fioci).
- Primer D4 (W 600, D 560, fronte 176/266/266, GTV Versalite H45): klizač 500, sanduk 539 × 500 spolja, 507 unutra; Stranica fioke 2 × 500×120 + 4 × 500×210; Prednja / zadnja 2 × 507×104 + 4 × 507×194; Pod fioke 3 × 507×500. D5 (fronta 116): stranice 500×70, prednja / zadnja 507×54, pod 507×500. (Riex NB58: 538 / 506.) (Sa GTV Modern slide 3D bi bilo 554 × 490, 522 unutra, dno uvučeno 13.)
- 3D (`partBoxes`): sanduk 20 mm iznad dna svog reda, 3 mm iza prednje ivice korpusa; **klizači** (siva metalna šina, dužina NL): kuglični između stranice korpusa i stranice fioke, visina 45, na sredini visine stranice fioke; skriveni ispod stranice fioke; vidi se u „Rasklopi“ i u rasklopljenom 3D na stranici elementa.

**Privremeno / otvoreno:** zarez ili bušenje pozadi za kuku skrivenog klizača nije u krojnoj listi (radi se po šablonu klizača); metalni box sistemi (GTV Modern Box, AXIS PRO, Blum Tandembox: seče se samo dno i zadnja strana) nisu na spisku; cena „Klizači za fioke (par)“ koristi stari ključ cenovnika `drawerKit`.

## Sokla (korisnik 2026-11-24)
- Seče se iz pločastog materijala i ide u krojnu listu: materijal = fronta elemenata, visina = nogice (`legs`), bez kanta.
- Podešavanje projekta `plinth`: **„po nizu“** (podrazumevano) = jedan komad po nizu elemenata na nogicama; duži od table (`sheet.l`) deli se na jednake komade. **„po elementu“** = komad ispod svakog elementa (prvi i poslednji u nizu prate kraj niza).
- Prednja strana sokle je 50 mm iza prednje strane korpusa.
- Krojna lista **jednog elementa** (stranica elementa, Konfigurator) sadrži soklu samo kad je „po elementu"; sokla „po nizu" ne pripada nijednom elementu i ide samo u krojnu listu kuhinje (korisnik 2026-11-25). Tada je ni 3D jednog elementa (stranica elementa, Konfigurator, hover u biblioteci) ne crta — samo nogice — a ispod mera stoji napomena „Sokla je zajednička za ceo niz …" (korisnik 2026-11-26).
- Unutrašnji ugao (dva niza na susednim zidovima, svaki kraj ≤ dubina drugog + 100 od ugla): niz koji ulazi dublje u ugao ide **kroz**, do zadnje strane druge sokle (dubina drugog − 50 − debljina); drugi **udara** u njegovu prednju stranu (dubina prvog − 50). Primer: A od 492 do 3200 = 2708; B do 510 od zida A = 1800 + 90 = 1890.

## Radna ploča na uglu (korisnik 2026-11-24)
- Ploča koja se spaja na uglu (`ugaoni spoj`) seče se **knap** uz prednju ivicu ploče koja ide kroz: počinje tačno jednu dubinu radne ploče od ugla, bez obzira gde počinje njen niz elemenata. Izrezi se mere od tog spoja. Spoj važi i kad niz elemenata staje do 20 cm dalje od te dubine (`CORNER_SLACK`, korisnik 2026-12-02): ploča zatvara razmak do prednje ivice ploče koja ide kroz, a zidna obloga ide do ugla.

## Instalacije i izrezi
- Instalacija pripada elementu ako je `offset` unutar `[el.offset, el.offset + W]` na istom zidu.
- Instalacija je **iza korpusa** ako je na istom zidu i strani, `offset` je u `[el.offset, el.offset + W]` i visina centra je u `[legs, legs + H]` (gornji: `[elevation, elevation + H]`). Utičnica iznad radne ploče zato nije iza donjeg elementa.
- Za element sa leđima (ne rerna, ne fronta aparata) pravi se **izrez u leđima**:
  - okvir oko centara svih takvih instalacija (x = `offset − el.offset`, y = `visina − legs`),
  - + `margin` 75 mm na svaku stranu,
  - zaokruženo **naviše na 50 mm**,
  - najmanje **300 × 250** (š × v),
  - centar izreza = centar okvira instalacija; ako bi izrez prišao ivici leđa bliže od 30 mm, pomera se ka unutra,
  - napomena dela leđa: `izrez {š}×{v} za {oznake}` (oznake: V voda, O odvod, S struja, T trofazna, G gas, spojene sa „+").
- Primer D2: V (500 od leve ivice elementa, h 500) i O (650, h 450) → okvir 150 × 50 → +150 → 300 × 200 → minimum → **300 × 250**, centar x 575, y 375 od dna korpusa. Napomena „izrez 300×250 za V+O".
- Upozorenja: voda/odvod nisu iza `sink` elementa; utičnica u zoni aparata (MSP) — predlog pomeranja.

## Ploče i obračun
- m² delova po materijalu → broj ploča = `ceil(m² × (1 + otpad%) / m² ploče)` (ili zaokruživanje na pola / po m², po pravilu).
- Kasnije: prava optimizacija krojenja (guillotine, rez 4 mm) zamenjuje procenu.

## Dužina i širina dela
- Materijal **sa šarom** (`grain: true`) i uključeno `followGrain`: `length` je uvek u smeru šare (vrata i bokovi: visina; fronte fioka: širina), optimizacija ne sme da rotira deo, a u krojnoj listi uz deo piše „šara ↑".
- Materijal **bez šare** (jednobojni, npr. W980, U708, HDF): `length` je **duža** stranica, `width` kraća. Pri zameni L i W menjaju se i oznake kanta (D ↔ K). Primer: „Vrata gornja" V1 → 597 × 366; leđa G1 → 716 × 596.
- Isključeno `followGrain`: kao bez šare.

## Varijante spoja (`rules.joint`) — mere delova se ne menjaju
| Spoj | Dno/vrh/pregrada (po kraju) | Vezna letva (po kraju) |
|---|---|---|
| `screw` holšraf (**podrazumevano od 2026-11-25**) | po rupama, vidi „Bušenje i spajanje — holšraf“ (dubina 560 → 5) | 2 (na 25 i 75) |
| `dowel+confirmat` | 3 tipla 8×35 + 2 konfirmata 7×50 | 2 tipla + 1 konfirmat |
| `minifix` (ekscentar) | 2 ekscentra 15 mm (kućište + klin) + 2 tipla | 1 ekscentar + 1 tipl |
| `confirmat` (samo konfirmat) | 3 konfirmata | 2 konfirmata |

## Ugaoni elementi (korisnik 2026-11-25: „krilo ugaonog je preveliko, udara u element u suprotnom uglu … proveri sve mere, i za viseće i sve moguće ugaone“)
Standard (EN 1116 / ISO 3055) ovo ne propisuje; pravilo je geometrija ugla.

**Šta je bilo pogrešno:** D1 1000 sa slepim delom 400 → krilo počinje 401 od zida B, a D5 na zidu B stoji ispred D1 do 578 (dubina 560 + fronta 18; ručka do ~608), bok mu je 22 mm ispred fronte D1 → slobodna ivica krila udara u D5 posle ~2° otvaranja. Drugo: slepi deo se uvek crtao levo, pa je kod U kuhinje (ugaoni na kraju zida A) krilo bilo uz sam ugao.

**Pravila:**
- **Slepi deo** ≥ dubina elementa koji stoji ispred njega (na drugom zidu) + njegova fronta + **maska 50**: `blindFor(dubina)` → donji 560 → **628**, gornji 320 → **388**.
- **Maska ugla** (`Maska ugla`, front materijal, visina kao krilo, kant kao fronta, bez ručke) stoji između slepog dela i krila: počinje tačno na ravni fronte elementa ispred i pokriva prostor za ručku i otvaranje. Između maske i krila fuga kao između fronti (3). **Donji ugaoni** (korisnik 2026-11-25: „ne treba dodatna maska osim ako se pojavljuje rupa … maska je okej da ostane, da zatvori taj deo ako je beli korpus“): maska = rupa između fronte elementa ispred i krila = slepi deo − (dubina + fronta) (`cornerMask`; ista dubina kao ovaj element): 628 → 50 (pokriva spoljni stubić), 578 → bez maske. Gornji ugaoni: uvek 50.
- **Krilo** = W − slepi deo − 3, šarke na strani **dalje od ugla**.
- **Strana slepog dela** = suprotno od šarki (`blindSpan`): šarke R → slepi deo levo (ugaoni na početku zida), šarke L → slepi deo desno (ugaoni na kraju zida, U kuhinja). Isto za fronte, 3D, pogled na zid, tlocrt (krst i krug otvaranja) i stubiće.
- **Donji ugaoni** (`corner-blind`): podrazumevano **1100** (Brzi start, primer): slepi 628 + krilo 469. 1000 bi dalo krilo 369 (preusko), 1200 → 569.
- **Gornji ugaoni**: gornji element sa `blindWidth` (polje „Slepi deo (gornji ugaoni)“ na stranici elementa): krilo na otvorenom delu + maska, bez stubića; slepi deo ≥ 388 (gornji ispred dubine 320). Brzi start za sada stavlja gornje samo na zid A, pa ugaoni gornji pravi korisnik. **Katalog „Ugaoni slepi gornji“** (korisnik 2026-12-08, bio je običan gornji 600 sa jednim krilom; ime 2026-12-15): širina **800**, red `doorBlind`, krilo 409 + maska 50. **Ugradnja kao donji slepi (korisnik 2026-12-15, engine `fitCorner`, važi za donji i gornji):** pri postavljanju slepi deo ide u bliži ugao zida, krilo se otvara od ugla (na početku zida šarke R, na kraju L); gornjem slepi deo = njegova dubina + fronta + maska (320 → 388) i stoji na elementu (`blindWidth`), red fronte nema svoju širinu, pa polje „Slepi deo“ menja krilo.
- **Ugaoni iz kataloga / Konfiguratora** (red `doorBlind`): isto — krilo + maska, slepi deo na strani ugla.
- **Provera rasporeda** (`layoutIssues`, ne blokira): za svako krilo / frontu fioke: zona = širina fronte × (fronta + 30 za ručku) ispred korpusa; ako u nju ulazi element sa drugog zida (korpus + njegova fronta, isti sloj i visina) → „D1: krilo udara u D5 u uglu — slepi deo treba najmanje 628 mm (sada 400)“; za element koji nije ugaoni: „pomeri … ili stavi ugaoni element“. Elementi koji se preklapaju javljaju se kao i do sada („se preklapaju“).
- **Najmanje dužine zida u Brzom startu:** L: A ≥ 2500, U: A ≥ 3600 (ugaoni 1100 + sudopera 800 + MSP 600 [+ ugaoni 1100]). Ako mašina za sudove ne stane: upozorenje „Nema mesta za mašinu za sudove pored sudopere na zidu A.“ (ranije je tiho nestajala).
- **Primer „Kuhinja Petrović“:** D1 1100 (slepi 628, krilo 469, maska 716 × 50), D2 1100, D3 1900, D4 2500, F 100 (3100–3200); izrez sudopere u radnoj ploči 1500 od levog kraja.

## Aspirator (korisnik 2026-11-26: „element sa aspiratorom nije dobar, manji je razmak za aspirator ili zavisi od aspiratora?“ → „kako misliš da je najbolje“)
Standard ovo ne propisuje; meru daje uputstvo aspiratora.
- **Niša** (red `hood`) je na dnu gornjeg elementa i visoka je **300** (ugradni aspirator 60, `fixtures/aparati.json` „560×300“). Kip krilo iznad dobija ostatak visine. Katalog „Iznad aspiratora“: `lift` null + `hood` 300 (ranije kip 360 + niša 360).
- **Rastojanje od ploče za kuvanje do dna aspiratora** ≥ **650** (električna / indukcija; plinska oko 750 — vidi uputstvo aspiratora). Sa podrazumevanim gornjim elementima (dno 1450, radna ploča 858) bilo bi samo 592.
- **Postavljanje iz biblioteke** (`hoodFit`): element zadržava gornju liniju ostalih gornjih elemenata, a dno mu ide na radnu ploču + 650 (radionica: dno 1508, visina 662).
- **Provera rasporeda** (ne blokira): gornji element sa nišom za aspirator iznad donjeg sa pločom (rerna ili `hob`), na istom zidu: „G9: aspirator je 592 mm iznad ploče za kuvanje (D5) — treba najmanje 650 (plinska oko 750, vidi uputstvo aspiratora).“
- Vrsta ploče (plinska / električna) još nije u modelu; kad bude, granica će biti 750 za plinsku.

## Bušenje i spajanje — holšraf (korisnik 2026-11-25: „i fioke i korpus sklapamo holšrafom 50, glava 18 traži frezenk“)
Nijedan standard ne propisuje položaj rupa ni broj spojnica (EN 1116 / ISO 3055 = mere kuhinje, EN 16122 / EN 14749 = čvrstoća i izdržljivost). Položaji prate naviku **sistema 32** (Hettich / Blum, sve bušilice i CNC): prvi red 37 od ivice.

- **Šraf** (`rules.screw`, podrazumevano `DEFAULT_SCREW` u `packages/engine/src/holes.ts`): holšraf **4 × 50**, glava Ø 18 upuštena (frezenk Ø 18), rupa kroz ploču Ø 5, pilot rupa u kant druge ploče Ø 3 dubine 50 − debljina ploče (18 → 32, 16 → 34). Prečnik 4 je pretpostavka (korisnik je dao 50 i 18).
- **Raspored po spoju** dužine L: prva i poslednja rupa e = min(37, L / 4) od krajeva, između ravnomerno, razmak najviše 150, najmanje 2: `n = max(2, ⌈(L − 2e) / 150⌉ + 1)`, položaji zaokruženi na mm, mereno od prednje ivice. Primeri: 560 → 37 / 159 / 280 / 402 / 523 (5); 320 → 37 / 160 / 283 (3); vezni komad 100 → 25 / 75 (2).
- **Korpus** (spoj `screw`): kroz stranicu (glava spolja) u kant poda, plafona, srednje stranice i veznih komada; na stranici rupe na sredini debljine ploče (9 od kraja za pod). Pod „ispod stranica“ (`bottomMode: under`): kroz pod / plafon u kraj stranice. Fah se ne šrafi (nosači). Stubić ugaonog: još bez rupa.
- **Sanduk fioke** (uvek holšraf): kroz stranicu fioke u krajeve prednje / zadnje strane (po visini strane) i u kraj poda fioke (po dužini sanduka). D4: strane 104 / 194 → 2, dužina 500 → 4 → **16 po fioci**.
- **Okov**: „Holšraf 4 × 50 (upušten, glava Ø 18)“ = broj rupa kroz ploču. Tiplovi / konfirmati se ne broje kod spoja holšraf (upuštena leđa i dalje dobijaju svoje konfirmate).
- **Gde se vidi:** CNC izvoz delova (DXF „Delovi pojedinačno“): slojevi `RUPA_D5` (krug kroz ploču), `UPUST_D18` (frezenk), `RUPA_KANT` (linija od ivice, dugačka kao rupa). Koordinate na delu: x od kraja W1, y od ivice L1 (korpus: prednja ivica; sanduk fioke: gornja ivica), po gotovoj meri.
- **Još nema:** rupe za šarke (čašica Ø 35), nosače faha (sistem 32, Ø 5 × 12), klizače (GTV H45: 37 od prednje ivice, pa 64 / 96 …), nogice; nacrt dela sa kotiranim rupama na ekranu; 3D šrafova.

## Varijante leđa (`rules.backMode`)
| Leđa | Mera leđa | Promena drugih delova | Okov |
|---|---|---|---|
| `nailed` HDF 3 nabijena (podrazumevano) | `(W − 4) × (H − 4)` | — | klamerice (vidi gore) |
| `groove` HDF 3 u nut | nut 4 × 8 mm, 10 mm od zadnje ivice, u bokovima, dnu (i vrhu). Donji: `(W − 22) × (H − 11)`; gornji/visoki sa vrhom: `(W − 22) × (H − 22)` | — | bez klamerica |
| `inset18` iverica 18 upuštena | leđa između bokova, na dnu: `(W − 36) × (H − 18)`, materijal korpusa, kant 0 | dno i vrh: dubina `D − 18`; donji element: samo prednja vezna letva | 3 konfirmata po boku + 2 kroz dno (i vrh) |

## Podrazumevana strana šarki (autoLayout i novi element)
- Dvokrilna vrata: `LR`. Fronta aparata (MSP): `down`.
- Ugaoni slepi: šarke na strani **dalje od ugla** (primer D1: `R`).
- Jednokrilna vrata (donji, visoki, gornji): šarke na strani **bližeg kraja niza**. Kraj niza je zid, ugao, prozor ili drugi prekid niza tog sloja. Primer: G1 `L`, G2 `R`, G3 `L`, G4 `R`, D6 `L`, V1 `L`.
- Korisnik uvek može da promeni stranu (2D editor ili ekran Element).
