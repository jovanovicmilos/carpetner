# 2D editor prostora (drag & drop)

Ekran: `design/Main.dc.html`. Radi kao prototip: u njegovom `<script>` delu je kompletna logika (geometrija, lepljenje, kolizije, crtanje zidova), pa je koristi kao referencu za `apps/web` i `packages/engine`.

## Raspored ekrana
**Aplikacija preko celog ekrana, strana se nikad ne skroluje** (`height: 100vh; overflow: hidden`). Plan (mreža) zauzima **ceo slobodan prostor desno od biblioteke** do desne ivice i do dna (bez okvira i bez razmaka; izmena 2026-11-30, ranije 4:3): razmera prikaza = izmerena visina / širina plana (`ASP`), pa je 1 mm isti vodoravno i uspravno; „Uklopi“ uklapa prostoriju u tu razmeru, a promena veličine prozora ne pomera prikaz. **Otvaranje prostora uvek uklapa prostoriju u plan** (korisnik 2026-11-30; ranije fiksni prikaz 4,8 m; prazan prostor = podrazumevani prikaz). **Mreža:** svetle kocke od 100 mm ispod jačih linija na 500 mm; kad je prikaz širi od 12 m vide se samo linije na 500 mm (korisnik 2026-11-30: „sitnija mreža“). **Nema trake alata ispod zaglavlja, nema stalnog desnog panela ni statusne trake** — sve kontrole plutaju nad planom, pa plan dobija ceo prostor između biblioteke i desne ivice.

Elementi ekrana (svi nad planom, `position: absolute` u kontejneru plana, 8 px od ivice, bele kartice sa senkom `0 4px 14px rgba(28,27,25,.10)`, radijus 10):

| Mesto | Šta | Detalji |
|---|---|---|
| levo | **Biblioteka** 240 px (jedini stalni panel) | zaglavlje „Biblioteka" + dugme ‹ koje je sakriva; kad je sakrivena, u traci alata se pojavi ikonica biblioteke kao prvo dugme |
| gore levo | **Traka alata (ikonice 36×36)** | Izaberi i pomeri (V) · Crtaj zidove (W) · \| · Poništi (Ctrl+Z) · \| · Mreža 50 mm · Pravi uglovi · Donji elementi · Gornji elementi · Legenda · **Odstupanja ×20** (samo kad neki zid ima izmeren profil — `docs/NERAVNI_ZIDOVI.md`) · „i". Uključeni prekidači: pozadina `#FBE3D3`, ikona `#7C2D0A`, unutrašnja ivica `#E2804D`; aktivan režim: crna pozadina, bela ikona. Svaka ikonica ima tamni tooltip ispod sa nazivom i prečicom (`data-tip`, uvek uključen — to je naziv dugmeta, ne „Pomoć") |
| gore u sredini | **Traka uputstva** (samo u režimu crtanja zidova ili postavljanja iz biblioteke) | narandžasta pilula: naslov + uputstvo, „Završi zid" (dok se crta) i „Gotovo / Otkaži · Esc" |
| gore desno | **⋯ Projekat** | meni: Uklopi prikaz · Brzi start · Učitaj primer · **Uvezi prostor (DXF, skener)** (radionica; `docs/NERAVNI_ZIDOVI.md` §5) · — · Novi prazan prostor |
| desno (samo kad je nešto izabrano) | **Panel mera** 300 px, plutajući (top 60, max visina 100 % − 124 px, svoj skrol) | natpis „Izabrano · …", naslov, × (sakriva panel, izbor ostaje; Enter ili dugme „Mere" ga vraća). Sadržaj: polja mera, vrsta, širine, otvaranje, instalacije iza, „Konstrukcija i krojna lista" / „Pogled na zid i instalacije". **Bez dugmadi Obriši/Dupliraj/Druga strana** — ona su u traci akcija i meniju |
| iznad izabranog | **Traka akcija** (tamna, `#1C1B19`, radijus 10) | prati element pri zumu/pomeranju (pozicija u % plana), iznad elementa, a ispod njega ako je element uz gornju ivicu; sakriva se dok se vuče i dok je otvoren meni. Vidi tabelu ispod |
| dole levo | **Provera** (čip) | zeleni „✓ Sve je u redu" ili narandžasti „! N upozorenja"; klik otvara karticu: upozorenja (klik na upozorenje bira element i otvara mere), 4 brojke (zidova, donjih, gornjih, radna ploča), zbir stavki |
| dole u sredini | koordinate kursora + (kad je Pomoć uključena) „Desni klik: opcije · Del: obriši · Ctrl+Z: poništi · Esc: otkaži" | bez pozadinske trake, `pointer-events: none` |
| dole desno | **Zum** − % + Uklopi | kao ranije |

Ispod 900 px: biblioteka je traka gore (max 150 px); panel mera ide preko donje polovine plana (levo/desno 8 px, max 48 %).

**Biblioteka**: tabovi Elementi | Prepreke, pretraga, „+ Prilagođeni element", „Ručke u projektu", katalog gotovih elemenata (klik = dodaj na izabrani zid na prvo slobodno mesto). Sve detalje vidi **`docs/KATALOG.md`**. Tab Prepreke ima iste grupe kao ranije:
  - **Otvori i prepreke**: prozor, vrata, radijator, **dimnjak** (uz zid: širina × dubina × visina, podrazumevano 500 × 400 do plafona 2600; na planu šrafiran 135°, natpis „Dimnjak“), stub, kanal, **ostalo** (slobodna prepreka sa nazivom);
  - **Instalacije**: voda V, odvod O, struja S (230 V), **trofazna T (400 V, #A15C00)**, gas G.

### Traka akcija (iznad izabranog)
| Izabrano | Dugmad (redom) |
|---|---|
| element | oznaka „D2 · Sudopera 800" · **otvaranje** (ikonica krila + L/D/2/–, klik kruži levo → desno → 2 krila → bez; samo za elemente sa vratima) · dupliraj pored (Ctrl+D) · \| · mere i vrsta (Enter; uključeno dok je panel otvoren) · konstrukcija i krojna lista (link) · ⋯ još opcija (otvara isti meni kao desni klik) · \| · **obriši** (crvena ikona) |
| zid | oznaka „Zid A · 3200" · dužina i debljina · pogled na zid i instalacije (link) · ⋯ · \| · obriši zid i sve na njemu |
| prepreka / instalacija | oznaka · mere i položaj · do plafona (dimnjak, stub, kanal, ostalo) · ⋯ · \| · obriši |

### Meni na desni klik (dug dodir 550 ms na tabletu)
Bela kartica 256 px, pojavljuje se na mestu kursora i okreće se levo/gore ako ne staje u plan. Naslov sive velike slova (npr. „D2 · SUDOPERA 800"), stavke 36 px sa ikonom, tekstom i prečicom desno. Desni klik takođe **bira** stavku.

| Na čemu | Stavke |
|---|---|
| element | segment **Otvaranje (gledano spreda): Levo / Desno / 2 krila / Bez** (samo elementi sa krilima) · segment **Ručke: Šipka / Dugme / Profil / Pritisak** (naslov „Ručke (kao projekat)“ dok element prati projekat) · Mere i vrsta `Enter` · Dupliraj pored `Ctrl+D` · Konstrukcija i krojna lista · — · **Obriši element** `Del` (crveno) |
| zid | Dužina i debljina `Enter` · Pogled na zid i instalacije · Nastavi zid od ovog ugla `W` · — · Obriši zid i sve na njemu `Del` |
| prepreka | Mere i položaj (instalacija: Visina od poda) `Enter` · Do plafona (2600) · Pogled na zid i instalacije · — · Obriši `Del` |
| prazan deo plana | Crtaj zid odavde `W` · Uklopi prikaz · Poništi `Ctrl+Z` · — · Sakrij/Prikaži gornje elemente · Legenda plana |

U režimu crtanja zidova desni klik završava trenutni zid (ili izlazi iz režima); dok se postavlja stavka iz biblioteke, desni klik otkazuje. Meni se zatvara na klik van njega, Esc, točkić i posle svake akcije.

### Tastatura (fokus na planu; ne radi dok se kuca u polje)
| Taster | Radnja |
|---|---|
| Delete / Backspace | obriši izabrano |
| Ctrl/Cmd + Z | poništi |
| Ctrl/Cmd + D | dupliraj pored |
| ← → ↑ ↓ | pomeri izabrano 10 mm duž zida (Shift = 50 mm); slobodne prepreke po X/Y |
| Enter | otvori panel mera |
| V / W | izaberi i pomeri / crtaj zidove |
| Esc | zatvori meni/popover → prekini zid → izađi iz režima → poništi izbor |

Kontejner plana ima `tabindex="0"` i dobija fokus na klik po planu; prečice se vezuju za njega, ne za `window`.

## Interakcije
| Radnja | Ponašanje |
|---|---|
| Dvoklik na element (korisnik 2026-11-25) | otvara element u Konfiguratoru (`/prilagodjeni?element=ID&iz=prostor`, „←" vraća u Prostor); isto olovka u traci akcija i „Uredi u konfiguratoru" u meniju na desni klik |
| Esc dok se postavlja stavka iz biblioteke (korisnik 2026-11-25) | otkazuje postavljanje (slušalac na prozoru, radi i kad plan nema fokus) |
| Novi prazan prostor | prvo modal upozorenja (korisnik 2026-11-26): „Novi prazan prostor? … Svi zidovi, otvori, instalacije i elementi koje sada imaš biće izbrisani. Možeš da vratiš sa Poništi (Ctrl+Z).“ — Otkaži / „Da, izbriši i počni ispočetka“ (crveno); isto za „Učitaj primer“. Posle potvrde briše sve; na dnu plana 15 s stoji „Prostor je ispražnjen.“ / „Učitan je primer.“ sa dugmetom **Poništi** (korisnik 2026-11-26: „gde je dugme poništi“ — u traci alata je samo ikonica), a Poništi u traci i Ctrl+Z rade i dalje i uključuje crtanje zidova; prazno stanje prikazuje 3 koraka |
| Crtanje zidova | klik po klik po uglovima; „Pravi uglovi" ograničava na 0/90°; lepljenje za mrežu 50 mm i za postojeće uglove (< 200 mm); klik na prvi ugao zatvara prostoriju; dupli klik, desni klik ili „Završi zid" prekida; dok se crta, vidi se dužina |
| Prevlačenje iz biblioteke (HTML5 DnD) | „duh" elementa se lepi uz najbliži zid (< 1500 mm) na stranu na kojoj je kursor; pozicija se zaokružuje na 50 mm; lepi se uz susede (< 150 mm); ostaje u unutrašnjoj dužini zida |
| Dodir/klik na stavku pa na plan | isto kao prevlačenje (tablet, telefon) |
| Pomeranje elementa | prevlačenje duž zida ili na drugi zid (pointer events + pointer capture); pomeraj > 40 mm = drag, inače izbor. Pointer capture se uzima tek kad pomeraj pređe 40 mm (inače `click` ode na plan i poništi izbor) |
| Prepreke | prozor/vrata/radijator i instalacije se lepe na zid; stub i kanal se slobodno postavljaju u prostor |
| Svojstva zida | dužina (unutrašnja mera) i debljina; promena dužine pomera susedni zid paralelno, pa uglovi ostaju pravi |
| Panel mera elementa | širina (polje + brzi izbor 300…1000), „od početka zida", **otvaranje: levo / desno / 2 krila / bez** (crta se otvoreno krilo pod 45° ispred elementa), instalacije iza, link na konstrukciju. Dupliraj / druga strana / obriši: traka akcija, meni, tastatura |
| Vrsta elementa | u svojstvima elementa: dugmad Donji / Sudopera / Fiokar / Rerna / MSP / Ugaoni / Filer (za gornji i visoki samo ta vrsta). Promena zadržava mesto i širinu; strana šarki se vraća na podrazumevanu. Sve ostale mere: ekran Element |
| Svojstva prepreke | od početka zida (uz zid), širina, **dubina** (radijator, dimnjak, stub, kanal, ostalo), visina, **naziv** (ostalo), dugme „Do plafona (2600)“ |
| Panel mera zida | dužina, debljina, dugme **„Pogled na zid i instalacije →“** (otvara ekran Pogled na zid za taj zid). Brisanje: traka akcija / meni / Delete |
| Polja za unos | čuvaju se na Enter ili kad polje izgubi fokus; prikaz i unos u mm ili cm |
| Poništi | istorija promena (60 koraka) |
| Zum i pomeranje plana | točkić = zum oko kursora; dugmad −/+ i „Uklopi" (dole desno, prikazan %); prevlačenje praznog dela plana (ili srednjim tasterom u bilo kom režimu) pomera pogled; mreža od 100 / 500 mm prati zum |

## Geometrija
- Zid: `a`, `b` (osa zida), `th` (debljina). Element: `wall`, `t` (pomeraj duž ose od `a`), `side` (+1 / −1 = strana normale), `w`.
- Element počinje na licu zida: pomeraj po normali `th/2`, dubina iz tipa (donji 560, gornji 320, visoki 560).
- **Unutrašnja dužina** = osa − `th/2` na svakom kraju koji je spojen sa drugim zidom. Kote, polja i „od početka zida" koriste unutrašnju meru, kao što stolar meri metrom.
- Slojevi: donji, gornji i visoki. Donji i gornji se ne sudaraju; visoki se sudara sa oba.

## Provere (upozorenja, nikad ne blokiraju)
- elementi se preklapaju (AABB, isti sloj, i po visini — element iznad drugog nije preklapanje);
- stub, kanal, ostalo ili dimnjak se preklapa sa elementom (gornji se ne proveravaju ako je prepreka niža od 1450);
- element zaklanja vrata; gornji/visoki element ide preko prozora; donji element je ispred radijatora;
- voda/odvod nemaju element ispred ili nisu iza sudopere.

## Implementacija u pravoj aplikaciji
- Plan u SVG-u (viewBox u mm); zum i pomeranje kao u prototipu, plus dva prsta na tabletu.
- Prečice na tastaturi: V (izaberi), W (zid), Esc (prekini), Delete, Ctrl+Z / Ctrl+Shift+Z, strelice (pomeraj 10 mm, sa Shift 50 mm).
- Zid se može podeliti (dodaj tačku) i povući za ugao; ugao koji nije 90° se unosi brojem.
- Model posle svake izmene ide u engine (krojna lista, 3D, cena se odmah osvežavaju).

## Pogled na zid i instalacije (`/zid/:id`)
- **Izbor instalacije (korisnik 2026-11-26):** klik na oznaku instalacije na crtežu (ili Enter / razmak kad je u fokusu) je bira: zeleni prsten oko oznake, njen red u tabeli „Instalacije“ desno je zelen i podebljan i skroluje se u vidljivo. Klik na red (ne na polje ili ×) bira obrnuto; ponovni klik ili klik u prazno crteža skida izbor.

## Izmene 2026-11-30
- **Bez „Druga strana zida“** (dugme u traci akcija, stavka menija, prečica F) — korisnik: „nepotrebno je“. Element i dalje ima `side`; podrazumevano je strana ka prostoriji.
- **Neravni zidovi u planu** (`apps/web/src/FitLayer.tsx`, referenca `design/screens/ProstorZidovi`): narandžaste trake uz zid gde je zazor, numerisana mesta (deo zida / ugao / pod) — klik otvara panel gore desno (grafikon ravnosti, izbor rešenja po pojasu, čuva se u `project.fit`); Provera dobija grupu „Montaža“, spisak „Za montažu“ i dugme „Montažni list (PDF)“. Detalji: `docs/NERAVNI_ZIDOVI.md`.

## Izmene 2026-12-01
- **Element iznad (do plafona)** — na izabranom gornjem elementu: dugme u traci akcija (ikonica „do plafona“, natpis „Dodaj element iznad (do plafona, klapna)“) i stavka menija „Dodaj element iznad (do plafona)“; pravi novi gornji (G…) sa klapnom na vrhu izabranog (`docs/KONSTRUKCIJA.md`). Element iznad je **zaseban korpus sa svojom dubinom** (korisnik: „mora da može da izađe recimo 20 cm napred“): u panelu Izabrano gornji elementi imaju i polja **Dubina** i **Od poda (donja ivica)**. Na planu element iznad ima pun obris svoje dubine, a klik prima u traci uz zid (pola dubine donjeg) i u delu koji viri ispred donjeg; donji zadržava ostatak za oznaku i klik (oba se biraju). Element samo sa klapnom nema izbor strane otvaranja ni luk vrata na planu (`hasHingedDoors`). Nema reference u `design/` — za Claude Design.
- **Gornji iz biblioteke na mesto gde već visi gornji** (korisnik 2026-12-01: „ne smanji taj gornji kako bi uklopio taj do plafona“): spušten / kliknut na plan iznad postojećeg gornjeg staje na njega (najviši u tom stubu), visina do plafona, širina najviše kao donji (engine `stackTarget` + `stackOnto`); zadržava svoju frontu iz biblioteke. Klik na karticu bez mesta na planu i dalje ide na prvo slobodno mesto.

## Changes 2026-12-15
- **Kote show the free space** (user: „kote treba da prikazuju i prazan prostor“). Engine `planDimensions` (`packages/engine/src/kote.ts`): wall obstacles in the floor zone (elevation < 900: free-standing fridge, chimney, radiator, column) join the chain like units, so the gaps around them are measured; on a wall without units they chain next to the doors / windows. The segment name under the line is the obstacle's (RADIJATOR, DIMNJAK, STUB or its label, e.g. FRIŽIDER 60 × 186). Segments under 140 mm (e.g. 50 to the corner) keep their number, smaller, under the line (`PlanArt.tsx` KoteLayer).
- **Donji elementi: prikaži / sakrij** (design `KoteOba`, `KoteGornji`, `KoteGornjiTeh`, `KoteDonjiTeh`; source `design/src/kote/gen.py`): rail toggle above „Gornji elementi“ (own two-path icon), also in the empty-plan right-click menu and in „Alati na planu“. Lower units hidden → they leave the plan (Tehnički boxes, Realni tops and shadows); with the wall units shown, Realni draws them solid and Kote switch to the wall-unit chain: `planDimensions(p, 'up')` = wall + tall units, wall obstacles reaching above 1400 (fridge, chimney, bojler; not a radiator), the gaps between them, no passages; tag „GORNJI“ at the chain start and under each wall unit. Both layers on = the lower chain, as before.
- **Blind corner units are placed like each other** (user: „ugaoni slepi … kao za donje tako i za gornje, po istom principu ugradnje“). Engine `fitCorner(e, inner)` runs on every library placement (Editor `place` / `quickAdd`) for the lower `corner-blind` and for a wall unit with a blind door („Ugaoni slepi gornji“, catalog `upCorner`): the blind part goes into the nearer wall corner and the door opens away from it (hinge R at the wall start, L at the end — the lower card was always R before); the wall unit's blind part = its depth + front + mask (`blindFor`, 320 → 388), stored on the element so Element → Slepi deo drives the door. The plan's door swing follows `blindSpan` on either side; the library thumbnail hatches the blind part of wall units too. Moving a placed corner unit into the other corner does not flip it (set Otvaranje by hand).
- **Bočna maska gornja / Filer gornji** (Biblioteka → Završni): a filler hung at the wall units' height (engine `isHung`: a `filler` with `elevation`). It takes the preset's wall-unit elevation / height / depth and the Gornji front group, is drawn and dimensioned with the wall units (Plan, Realni, Pogled na zid, Nacrti, 3D) and hides with „Gornji elementi“; no worktop, plinth or legs (`underWorktop`). Element page shows „Od poda“ for it.
- **3D previews of one unit** (library hover card, Element → 3D, Konfigurator, site kitchen) show only the unit: the room's openings and obstacles are cleared (a free-standing fridge near the start of the first wall used to stand next to every unit).
