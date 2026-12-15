# Katalog gotovih elemenata i Prilagođeni element

Podaci: `fixtures/katalog.json` (32 stavke). Ekrani: biblioteka u Prostoru (`Main`), **Prilagođeni element** (`design/Konfigurator.dc.html`), Admin → tab „Katalog elemenata" (`design/Biblioteka.dc.html`).

## Princip
Postoji **jedan parametarski element**. Gotov element iz kataloga je samo podrazumevana konfiguracija (vrsta, mere, redovi fronte, unutrašnjost). Prilagođeni element je ista konfiguracija sa svim podešavanjima. Šablon radionice („Moji šabloni") je sačuvana konfiguracija (`element_templates`). Zato se katalog širi bez novog koda.

## Biblioteka u Prostoru (levi panel, 240 px)
Redom odozgo:
1. Naslov „Biblioteka" + ‹ (sakrij).
2. Tabovi **Elementi | Prepreke** (segment, visina 34).
3. Pretraga (filtrira po nazivu i grupi; prazno stanje: „Nema stavke za „…". … napravi prilagođeni element").
4. (Elementi) dugme **„+ Prilagođeni element"** (isprekidana ivica `#B4440E`, pozadina `#FFF8F3`) → Konfigurator.
5. (Elementi) **„Ručke u projektu"** — select sa 4 načina (`docs/OTVARANJE.md`).
6. Uputstvo: sa izabranim zidom „Klik dodaje element na Zid A na prvo slobodno mesto…", bez zida „Izaberi zid (klik na plan) pa klikni element…".
7. Grupe (naslov velikim slovima + broj stavki + „i"): Moji šabloni · Donji 13 · Gornji 7 · Visoki 9 · Završni 2. Kartice 2 u redu, min visina 96: sličica fronte (visina 34 donji / 30 gornji / 50 visoki, u razmeri), naziv 12px, širina mono 11px.

**Upper side mask and filler (user 2026-12-15):** Završni also has „Bočna maska gornja“ (19) and „Filer gornji“ (50–200), next to the lower „Bočna maska“ / „Filer“ (catalog `upMask`, `upFiller`, layer up). They are the same filler (one front strip H − 4 × W − 4, no handle), hung: `elevation` is set (engine `isHung`), so they take the preset's wall-unit height, depth and „Od poda“, the Gornji front decor and the wall-unit layer (wall-unit Kote, „Gornji elementi“ toggle), with no worktop, plinth or legs (`underWorktop`). **Ugaoni slepi gornji** (name since 2026-12-15) is placed like the lower blind corner: blind part into the nearer corner (`fitCorner`).

**Ugaone kartice (2026-12-08):** Donji: „Ugaoni slepi“, odmah iza „Ugaoni L (Г)“ 900 × 900. Gornji: „Ugaoni slepi gornji“ (ime od 2026-12-15) = pravi ugaoni sa slepim delom (katalog `upCorner`: širina **800**, red `doorBlind`, slepi deo 388 = dubina 320 + fronta + maska, slepi deo u bliži ugao kao kod donjeg (`fitCorner`) → krilo 409 + maska 50; do 2026-12-08 bio je običan gornji 600 sa jednim krilom), odmah iza njega „Ugaoni L gornji (Г)“ 600 × 600 (`cornerLUp`, gornji element sa `armB`, nije red kataloga, konstrukcija u `docs/KONSTRUKCIJA.md`). Obe L kartice idu samo u ugao (`isLItem` + `lSpot`: klik = prvi slobodan ugao izabranog zida, u svom sloju; prevlačenje van ugla → „Ugaoni L ide u ugao dva zida — prevuci ga do ugla.“), sličica = L pogled odozgo (`LIcon`). Pretraga „ugaoni gornji“ ne nalazi „Ugaoni L gornji“ (traži ceo niz).

### Hover = element u realnom 3D (korisnik 2026-11-26)
Zadržavanje miša na kartici elementa (350 ms) otvara karticu desno od biblioteke (shadcn HoverCard, 280 px): taj element sam u realnom 3D (kako bi bio napravljen u ovom projektu: mere iz preseta, materijali i ručke projekta), ispod naziv, širina i „Klik … · prevuci za tačno mesto" (umesto ranijeg `title`). **Ikonice (2026-11-26, Claude Design, opcija 1):** element u 3/4 pogledu (`apps/web/src/UnitIcon.tsx` = dizajn `unitIcon`): raspored fronti u razmeri, ručke po otvaranju projekta, desna strana i vrh korpusa, sokla, senka, sudopera i slavina, oznake šarki (crtice na strani šarki, kod kipa gore), slepi deo ugaonog šrafiran. Kartica 60 px visine (visoki 92), najviše 84 široko; na hover / izbor ikonica se podigne 2 px. Isti crtež u panelu elementa („Izgled elementa sa izabranim ručkama“, 110 / 170 px) i u adminu kataloga. Pravila: `design/BRIEF_LIBRARY_ICONS.md`, odeljak „Answer from Claude Design“. **Prepreke i instalacije** (tab Prepreke, isti dan): `ObstacleIcon` (48 × 48, 46 px; prozor, vrata, radijator, dimnjak, stub, kanal, ostalo na liniji poda; instalacije kao zaobljena pločica u boji sa plana sa simbolom: slavina, rešetka odvoda, utičnica, 5-polna utičnica, plamen). Na planu ostaju slova.

### Klik na karticu = dodaj (quickAdd)
- Ciljni zid: izabrani zid → zid izabranog elementa/prepreke → poslednji zid na koji je nešto dodato → inače „naoružaj" stavku (uputstvo gore: „Klikni na zid na koji ide …").
- Strana zida: strana postojećih elemenata istog sloja na tom zidu, inače +1.
- Pozicija: prvi razmak od početka zida (unutrašnja dužina) u koji staje širina, preskačući elemente sa kojima se sudara po sloju (donji/gornji/visoki; visoki se sudara sa svima).
- Ako nema mesta: stavka ostaje naoružana, uputstvo „Na zidu A nema 600 mm slobodno — klikni na drugi zid ili smanji susedni element."
- Posle dodavanja element je izabran (traka akcija + panel mera).
- Prevlačenje radi kao ranije (tačno mesto i strana).
- Tab Prepreke: klik naoruža, pa klik na zid (kao ranije).

### Sličica fronte
Generiše se iz redova fronte (`front`) i važećeg načina otvaranja: ploča `#EFE9DE` sa ivicom, aparat taman (`#2B2A28`), staklo `#D6E3F5`, otvoreno/unutrašnje fioke isprekidano, ručke tamne (šipka, tačka za dugme, linija za profil, ništa za pritisak). Ista funkcija crta i veću sliku u panelu mera i u Adminu (`frontThumb` u `Main.dc.html`).

## Panel mera elementa (dopuna)
Iznad polja: sličica fronte (visina 84, visoki 150). „Vrsta" je **select** sa svim elementima istog sloja iz kataloga (menja vrstu na istom mestu i širini). Novo polje **„Ručke i otvaranje"**: „Kao projekat (Profil)" + 4 načina.

## Prilagođeni element (`Konfigurator`)
Zaglavlje projekta (aktivno „4 Elementi"), traka: „← Prostor", naslov + „i", sažetak u mono („Donji 600 × 720 × 560 · 3 reda · Kao projekat (profil)"), desno „Sačuvaj kao šablon" (dijalog sa nazivom → toast „„…" je sačuvan u Moji šabloni") i „Dodaj u prostor".

| Kolona | Sadržaj |
|---|---|
| Levo 380 px (skrol) | **1 Osnova**: Donji / Gornji / Visoki (menja podrazumevane mere i redove), Širina / Visina / Dubina, brze širine, napomena o sokli · **2 Fronta**: brzi rasporedi po vrsti, redovi (broj, vrsta: Krilo / 2 krila / Fioka / Aparat (otvor) / Staklo (vitrina) / Otvoreno, visina mm ili prazno = ostatak sa „auto N", gore/dole/ukloni), „+ Dodaj red", šarke za 1 krilo Levo/Desno · **3 Unutrašnjost**: Police i Unutrašnje fioke (−/+), Leđa (u žlebu / na preklop) · **4 Ručke i otvaranje**: 5 kartica (Kao projekat preko cele širine + 4 načina), razmak šipke, objašnjenje za profil/pritisak, boja · **5 Materijali**: Korpus, Fronta, Kant fronte (kvadratić boje) |
| Sredina | crtež spreda u mm: korpus, sokla, fronte u boji materijala, aparati tamni, staklo, otvoreno, isprekidani trougao šarki (vrh na strani šarki), ručke u boji ručke, kote (`#B4440E`, tekst `#7C2D0A`): širina dole, visina i sokla desno, visine redova levo. Gore desno upozorenja (zbir redova > visine, fioka < 110, krilo > 600) ili „Konstrukcija je u redu" |
| Desno 360 px | **Krojna lista elementa** (Deo + materijal/kant, Kom, Mera duža × kraća) i **Okov** (stavke zavisne od otvaranja istaknute) |

Formule (ploča 18, HDF 3, zazor 3; moraju dati `fixtures/konfigurator-primer.json`):
- Stranica 2 × H × D; Dno (W − 36) × D; donji: Veza gore 2 × (W − 36) × 100, gornji/visoki: Plafon (W − 36) × D
- Polica n × (W − 38) × (D − 20); Leđa u žlebu (W − 22) × (H − 22), na preklop (W − 4) × (H − 4)
- Red visine h: fronta (W − 3) × (h − 3 − profil); 2 krila: 2 × ((W − 6) / 2) × (h − 3 − profil); aparat: „Maska aparata" iste mere; otvoreno: bez fronte; staklo: alu ram (okov)
- Fioka (i unutrašnja): Dno fioke (W − 76) × (D − 60), Leđa fioke (W − 123) × 120
- Okov: šarke po krilu (≤ 900: 2, ≤ 1600: 3, više: 4), vođice 1 par po fioci, nogice 4 (W ≥ 800: 6) ili nosači gornjeg 2, nosači police 4 po polici, konfirmat/tipl 8 (donji) / 4, + stavke iz `docs/OTVARANJE.md`

**Uređivanje postojećeg elementa (korisnik 2026-11-25):** svaki element iz kuhinje (i Brzi start / primer) otvara se u Konfiguratoru: `/prilagodjeni?element=ID`. Klasičan element (krila, fioke, rerna, ugaoni, frižider) prevodi se u redove fronte (engine `asRows`: red = fronta + 4; rerna = niša `oven60` + fioke dole; visoki = gornje krilo + krilo frižidera; ugaoni = red „Ugaono krilo (slepi deo + maska)" `doorBlind`); MSP fronta i filer se ne otvaraju. „Sačuvaj izmene" upisuje redove u element. Ulazi: Prostor — **dvoklik na element**, olovka u traci akcija, desni klik „Uredi u konfiguratoru" (`&iz=prostor`: „←" i čuvanje vraćaju u Prostor); stranica elementa — dugme **„Otvori u konfiguratoru"** u gornjoj traci pored „Sačuvaj kao šablon" (korisnik 2026-11-26) i „Uredi u konfiguratoru" u odeljku fronte (vraća na element); nema ga za MSP frontu i filer. Stepper „Police" se zove „Fahovi".

**Izmena dela u krojnoj listi (korisnik 2026-11-26: „poenta je da se update-uje količina i da se izbriše komad za taj deo“; ostatak od ranije kuhinje je samo primer):** svaki red krojne liste elementa ima olovku „Izmeni deo“: **Količina** (0–99, može i više nego po pravilu; ispod piše „po pravilu n“), **Napomena** (krojna lista i nalepnica, opciono), **Obriši deo**, **Vrati kako je bilo**. Red pokazuje novu količinu i „bilo n“, obrisan deo je precrtan sa „obrisan“. Krojna lista za pilanu, ploče, kant i cena idu po novoj količini; okov se ne menja. Čuva se u `Element.overrides` sa „Sačuvaj izmene“; vidi se i na stranici elementa.

**Poništi / Vrati (korisnik 2026-11-26):** dugmad u gornjoj traci (pre „Sačuvaj kao šablon“) i Ctrl+Z / Ctrl+Shift+Z (Ctrl+Y) van polja za unos (u polju radi poništavanje kucanja u browseru). Istorija nacrta elementa: izmene bliže od 600 ms su jedan korak, najviše 100 koraka; nestaje kad se Konfigurator zatvori.

**Širine kolona (korisnik 2026-11-26):** leva (podešavanja, 300–640 px, podrazumevano 380) i desna (krojna lista i okov, 280–760, podrazumevano 360) menjaju se razdelnikom (`Splitter.tsx`: prevlačenje, ← / → 20 px, dvoklik = podrazumevano); pamti se u browseru (`kroj.konfLeft`, `kroj.konfRight`). Isti razdelnik je na stranici elementa (crtež / desna kolona).

**Sredina — tabovi „Spreda" / „3D" (korisnik 2026-11-25):** 3D je nacrt elementa sam (bez zidova i radne ploče), sklopljen; dugmad dole desno „Otvori" / „Zatvori" i „Rasklopi" / „Sklopi" (animirano, `docs/3D.md` „Rasklopi and Otvori"); klik na dasku označi njen red u krojnoj listi desno i obrnuto. Ista 3D kartica je i na stranici elementa (tabovi „Crtež" / „3D").

Ovo su pravila prikaza u konfiguratoru; konačna krojna lista ide kroz `generateParts` sa pravilima radionice (`docs/KONSTRUKCIJA.md`, smer šare, umanjenje za kant). Za podrazumevana pravila rezultati moraju biti isti.

## Admin → Katalog elemenata
Kartice po grupama (sličica, naziv, Š × V × D, kvačica „U biblioteci"). Sakrivena stavka: isprekidana ivica, providnost 0,7, ne pojavljuje se u biblioteci Prostora.
