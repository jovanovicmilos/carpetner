import json, csv, io, re, sys
import os
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
M = open(R + 'design/Main.dc.html').read().split('\n')
HEAD = '\n'.join(M[:123])
A = open(R + 'design/AdminShell.dc.html').read()
ACSS = re.search(r'(\.k-top\{.*?)\n</style>', A, re.S).group(1)
HDR = re.search(r'(<header style="display: flex; align-items: center; gap: 14px; height: 52px.*?</header>)', A, re.S).group(1)

FMT = {  # column → (required, format) for the template table
    'sifra': 'tekst, jedinstveno', 'naziv': 'tekst', 'proizvodjac': 'tekst', 'vrsta': 'iverica · mdf · hdf · fronta · radna-ploca · ledja',
    'debljina_mm': 'broj (mm)', 'duzina_mm': 'broj (mm)', 'sirina_mm': 'broj (mm)', 'dekor_sifra': 'tekst', 'povrsina': 'tekst (ST2, PW…)',
    'sara': 'da / ne', 'boja_hex': '#RRGGBB', 'jedinica': 'kom · par · komplet · m · ploča …', 'cena_rsd': 'broj, zarez za decimale',
    'dobavljac': 'naziv iz Dobavljača', 'slika': 'ime fajla u ZIP-u ili https adresa', 'materijal': 'ABS · PVC · melamin',
    'podkategorija': 'sarka · vodjica · nogica · rucka …', 'uloga': 'hingeSet, drawerKit, leg … (prazno = bez uloge)',
    'svojstva': 'kljuc=vrednost | kljuc=vrednost', 'pakovanje_kom': 'broj', 'nisa_sirina_mm': 'broj (mm)', 'nisa_visina_mm': 'broj (mm)',
    'nisa_dubina_mm': 'broj (mm)', 'visina_mm': 'broj (mm)', 'dubina_mm': 'broj (mm)', 'ugradni': 'da / ne', 'pib': '9 cifara', 'adresa': 'tekst',
    'mesto': 'tekst', 'kontakt': 'ime i prezime', 'telefon': 'tekst', 'email': 'e-pošta', 'rok_dana': 'broj dana', 'dostava_rsd': 'broj',
    'besplatna_dostava_od_rsd': 'broj', 'kategorije': 'ploce | kant | okov …', 'logo': 'ime fajla ili adresa', 'sifra_dobavljaca': 'tekst',
    'nasa_sifra': 'šifra iz kataloga', 'vazi_od': 'GGGG-MM-DD'}
REQ = {'ploce': 'sifra naziv vrsta debljina_mm duzina_mm sirina_mm jedinica cena_rsd', 'kant': 'sifra naziv debljina_mm sirina_mm jedinica cena_rsd',
       'okov': 'sifra naziv podkategorija jedinica cena_rsd', 'repro': 'sifra naziv podkategorija jedinica cena_rsd', 'aparati': 'naziv vrsta sirina_mm visina_mm dubina_mm',
       'usluge': 'sifra naziv jedinica cena_rsd', 'dobavljaci': 'naziv', 'cenovnik-dobavljaca': 'dobavljac cena_rsd'}
TITLES = {'ploce': 'Ploče', 'kant': 'Kant', 'okov': 'Okov', 'repro': 'Repro materijal', 'aparati': 'Aparati', 'usluge': 'Usluge i rad', 'dobavljaci': 'Dobavljači', 'cenovnik-dobavljaca': 'Cenovnik dobavljača'}
CHECK = {
    'okov': ([12, 31, 2], [['Izmena', '71B3550', 'Šarka CLIP top BLUMOTION 110° na rub', '690,00', '715,00', ''], ['Novo', '71B3750', 'Šarka CLIP top 155° na rub', '', '1.290,00', ''],
             ['Izmena', 'PB-H45-500', 'Klizači Versalite H45 500 soft close', '1.450,00', '1.490,00', ''], ['Greška', 'NG-200', 'Nogica 200 mm', '', 'dvesta', 'cena_rsd nije broj'],
             ['Novo', 'UA-192-CR', 'Ručka šipka 192 crna mat', '', '360,00', ''], ['Greška', '', 'Vešaljka bez šifre', '', '280,00', 'nedostaje sifra']]),
}
def tpl(name):
    rows = list(csv.reader(io.StringIO(open(R + 'fixtures/import/%s.csv' % name, encoding='utf-8').read()), delimiter=';'))
    req = REQ[name].split()
    cols = [{'n': h, 'req': h in req, 'fmt': FMT.get(h, 'tekst'), 'ex': rows[1][i] if len(rows) > 1 else ''} for i, h in enumerate(rows[0])]
    ck = CHECK.get(name) or ([len(rows) - 1, 3, 1], [['Novo' if i % 3 else 'Izmena', r[0], r[1] if len(r) > 1 else '', '' if i % 3 else '1.000,00', '1.050,00', ''] for i, r in enumerate(rows[1:4])] + [['Greška', '', '(prazan red 7)', '', '', 'nedostaje naziv']])
    return {'title': TITLES[name], 'file': name + '.csv', 'cols': cols, 'rows': rows[1:], 'count': 48, 'counts': ck[0], 'check': ck[1]}
TEMPLATES = {k: tpl(k) for k in TITLES}

CSS = '''
.k-mi{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:6px;font-size:14px;color:#1C1B19;text-decoration:none;border:0;background:transparent;width:100%;text-align:left;font-family:inherit;cursor:pointer}
.c-card{position:relative;display:flex;flex-direction:column;background:#FFFFFF;border:1px solid #DDD8CE;border-radius:10px;overflow:hidden;cursor:pointer;text-align:left;padding:0;font:inherit;color:inherit;transition:box-shadow .15s,border-color .15s}
.c-card:hover{border-color:#BDB5A6;box-shadow:0 4px 12px rgba(28,27,25,.08)}
.c-card:focus-visible{outline:none;border-color:#2E6B4E;box-shadow:0 0 0 3px rgba(46,107,78,.30)}
.c-chk{position:absolute;left:8px;top:8px;width:22px;height:22px;border-radius:5px;border:1.5px solid #BDB5A6;background:#FFFFFF;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .1s;cursor:pointer;padding:0}
.c-card:hover .c-chk,.c-chk[aria-checked="true"]{opacity:1}
.c-chk[aria-checked="true"]{background:#2E6B4E;border-color:#2E6B4E;color:#FFFFFF}
.c-badge{font-size:11.5px;font-weight:600;padding:1px 7px;border-radius:999px;white-space:nowrap}
.c-tbl{width:100%;border-collapse:collapse;font-size:13.5px}
.c-tbl th{font-weight:500;color:#5F5A52;text-align:left;padding:8px 10px;border-bottom:1px solid #DDD8CE;background:#FAF8F4;white-space:nowrap}
.c-tbl td{padding:6px 10px;border-bottom:1px solid #EFEBE4;vertical-align:middle}
.c-tbl tr:hover td{background:#FAF8F4}
.c-x{font-size:12.5px;font-family:'IBM Plex Mono',monospace}
.c-pill{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border:1px solid #DDD8CE;border-radius:999px;background:#FFFFFF;font:500 13px 'IBM Plex Sans',sans-serif;color:#3D3A35;cursor:pointer;flex:none}
.c-pill:hover{background:#F3F1EC}
.c-pill[aria-pressed="true"]{background:#1F2B24;border-color:#1F2B24;color:#FFFFFF}
.c-pill span{font-family:'IBM Plex Mono',monospace;font-size:11.5px;opacity:.75}
.c-sec{display:flex;flex-direction:column;gap:12px;padding:16px 20px;border-bottom:1px solid #EAE6DE}
.c-sec h3{margin:0;font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#5F5A52}
.c-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
'''

CHECK_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path></svg>'
def ic(d, s=16): return '<svg width="%d" height="%d" viewBox="0 0 24 24" aria-hidden="true"><path d="%s" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>' % (s, s, d)
UP, DOWN, PLUS, X, SEARCH, IMG, TRASH, COPY, GRID, LIST = (ic('M12 15V4M7 9l5-5 5 5M5 20h14'), ic('M12 4v11M7 10l5 5 5-5M5 20h14'), ic('M12 5v14M5 12h14'), ic('M6 6l12 12M18 6 6 18'),
    ic('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4'), ic('M4 5h16v14H4zM4 15l5-5 5 5 3-3 3 3M15 9h.01', 28), ic('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
    ic('M9 9h11v11H9zM5 15H4V4h11v1'), ic('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'), ic('M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'))
def tip(t, cls=''): return '<button type="button" class="k-tip %s" aria-label="Objašnjenje">i<span class="k-pop" role="tooltip">%s</span></button>' % (cls, t)
def sel(v, aria=''):
    return ('<div style="{{%s.wrap}}"><button type="button" role="combobox" aria-haspopup="listbox" aria-label="%s" aria-expanded="{{%s.open}}" onClick="{{%s.toggle}}" onKeyDown="{{%s.key}}" class="ui-select ui-trigger">{{%s.label}}</button>'
            '<sc-if value="{{%s.isOpen}}" hint-placeholder-val="{{ false }}"><div role="listbox" class="ui-listbox" style="{{%s.box}}"><sc-for list="{{%s.opts}}" as="o" hint-placeholder-count="4"><button type="button" role="option" aria-selected="{{o.sel}}" onClick="{{o.pick}}" class="ui-option"><span>{{o.t}}</span><sc-if value="{{o.on}}" hint-placeholder-val="{{ false }}">%s</sc-if></button></sc-for></div></sc-if></div>') % (v, aria, v, v, v, v, v, v, v, CHECK_SVG)
def svgp(lst, style, label=''):
    return '<svg viewBox="0 0 160 120" %s style="%s"><sc-for list="{{%s}}" as="q" hint-placeholder-count="6"><path d="{{q.d}}" fill="{{q.f}}" stroke="{{q.s}}" stroke-width="{{q.w}}" stroke-linecap="round" stroke-linejoin="round"></path></sc-for></svg>' % ('role="img" aria-label="%s"' % label if label else 'aria-hidden="true"', style, lst)

CARD = '''<div class="c-card" role="button" tabindex="0" onClick="{{c.open}}" style="{{c.cardStyle}}">
  <div style="position: relative; aspect-ratio: 4 / 3; background: #F7F5F0; border-bottom: 1px solid #EFEBE4">''' + svgp('c.pic', 'width: 100%; height: 100%; display: block', '{{c.name}}') + '''
    <button type="button" class="c-chk" role="checkbox" aria-checked="{{c.chk}}" aria-label="Izaberi {{c.name}}" onClick="{{c.toggle}}"><sc-if value="{{c.chkOn}}" hint-placeholder-val="{{ false }}">''' + CHECK_SVG + '''</sc-if></button>
    <span style="position: absolute; right: 8px; top: 8px; display: flex; gap: 4px"><sc-if value="{{c.isDef}}" hint-placeholder-val="{{ false }}"><span class="c-badge" style="background: #1F2B24; color: #FFFFFF" title="{{c.roleT}}">Podrazumevano</span></sc-if><sc-if value="{{c.noPrice}}" hint-placeholder-val="{{ false }}"><span class="c-badge" style="background: #FBE3D3; color: #7C2D0A">Bez cene</span></sc-if></span>
  </div>
  <div style="display: flex; flex-direction: column; gap: 3px; padding: 10px 12px 12px; flex: 1">
    <strong style="font-size: 13.5px; font-weight: 600; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 35px">{{c.name}}</strong>
    <span class="c-x" style="color: #8A8378; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{{c.meta}}</span>
    <sc-if value="{{c.hasSup}}" hint-placeholder-val="{{ true }}"><span style="font-size: 12px; color: #1D4632; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{{c.sup}}</span></sc-if>
    <span style="display: flex; align-items: baseline; gap: 4px; margin-top: auto; padding-top: 4px; white-space: nowrap"><strong class="c-x" style="font-size: 14px; font-weight: 600; color: #1C1B19">{{c.price}}</strong><span style="font-size: 12px; color: #5F5A52">{{c.unit}}</span></span>
  </div>
</div>'''

ROW = '''<tr>
  <td style="width: 34px"><button type="button" class="c-chk" role="checkbox" aria-checked="{{c.chk}}" aria-label="Izaberi {{c.name}}" onClick="{{c.toggle}}" style="position: static; opacity: 1"><sc-if value="{{c.chkOn}}" hint-placeholder-val="{{ false }}">''' + CHECK_SVG + '''</sc-if></button></td>
  <td style="width: 52px; padding: 4px 6px">''' + svgp('c.pic', 'width: 48px; height: 36px; display: block; border-radius: 4px; border: 1px solid #EFEBE4; background: #F7F5F0') + '''</td>
  <td><button type="button" onClick="{{c.open}}" style="border: 0; background: none; padding: 0; font: 500 13.5px 'IBM Plex Sans', sans-serif; color: #1C1B19; cursor: pointer; text-align: left">{{c.name}}</button><div class="c-x" style="color: #8A8378">{{c.code}}</div></td>
  <td>{{c.maker}}</td><td>{{c.subT}}</td>
  <td><sc-if value="{{c.isDef}}" hint-placeholder-val="{{ false }}"><span class="c-badge" style="background: #1F2B24; color: #FFFFFF">{{c.roleT}}</span></sc-if></td>
  <td>{{c.sup}}</td>
  <td style="width: 130px"><input class="ui-input ui-num" aria-label="Cena {{c.name}}" value="{{c.priceV}}" onChange="{{c.priceCh}}" style="height: 32px; text-align: right; font-size: 13px"></td>
  <td style="color: #5F5A52; white-space: nowrap">{{c.unit}}</td>
</tr>'''

SUPCARD = '''<div class="c-card" role="button" tabindex="0" onClick="{{s.open}}" style="padding: 16px; gap: 10px">
  <div style="display: flex; gap: 12px; align-items: center"><span style="{{s.logoStyle}}" aria-hidden="true">{{s.logo}}</span><div style="display: flex; flex-direction: column; min-width: 0"><strong style="font-size: 16px">{{s.name}}</strong><span style="font-size: 13px; color: #5F5A52">{{s.city}}</span></div></div>
  <span style="display: flex; flex-wrap: wrap; gap: 4px"><sc-for list="{{s.cats}}" as="k" hint-placeholder-count="3"><span class="c-badge" style="background: #F2F8F4; color: #1D4632; font-weight: 500">{{k.t}}</span></sc-for></span>
  <span style="font-size: 13px; color: #3D3A35">{{s.contact}}</span><span style="font-size: 13px; color: #3D3A35">{{s.lead}} · {{s.delivery}}</span>
  <span class="c-x" style="color: #5F5A52; border-top: 1px solid #EFEBE4; padding-top: 8px">{{s.n}}</span>
</div>'''

SHEET = '''<sc-if value="{{sheet.has}}" hint-placeholder-val="{{ false }}">
<div style="position: absolute; inset: 0; background: rgba(28,27,25,0.32); z-index: 40" onClick="{{closeSheet}}"></div>
<aside role="dialog" aria-modal="true" aria-label="{{sheet.title}}" style="position: absolute; right: 0; top: 0; bottom: 0; width: 600px; background: #FFFFFF; z-index: 41; box-shadow: -12px 0 30px rgba(0,0,0,0.18); display: flex; flex-direction: column" onClick="{{closePop}}">
  <header style="display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px 14px; border-bottom: 1px solid #DDD8CE">
    <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px"><span style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #2E6B4E">{{sheet.kicker}}</span><h2 style="margin: 0; font-size: 20px; font-weight: 600">{{sheet.title}}</h2></div>
    <button type="button" class="ui-btn ui-ghost ui-icon" aria-label="Zatvori" onClick="{{closeSheet}}">''' + X + '''</button>
  </header>
  <div style="flex: 1; min-height: 0; overflow-y: auto">
    <div class="c-sec">
      <h3>Slika''' + tip('Prevuci sliku ovde, nalepi je (Ctrl+V) ili izaberi fajl. Prva slika je glavna — nju vidiš na kartici. PNG, JPG, WebP do 5 MB.') + '''</h3>
      <sc-if value="{{sheet.hasPic}}" hint-placeholder-val="{{ true }}">
      <div style="display: flex; gap: 12px; align-items: flex-start">
        <div style="width: 300px; aspect-ratio: 4 / 3; border: 1px solid #DDD8CE; border-radius: 8px; overflow: hidden; background: #F7F5F0; flex: none">''' + svgp('sheet.pic', 'width: 100%; height: 100%; display: block', 'Glavna slika') + '''</div>
        <div style="display: flex; flex-direction: column; gap: 8px; flex: 1">
          <div style="display: flex; gap: 8px"><sc-for list="{{sheet.thumbs}}" as="t" hint-placeholder-count="2"><span style="width: 64px; height: 48px; border-radius: 6px; overflow: hidden; background: #F7F5F0; {{t.st}}">''' + svgp('t.p', 'width: 100%; height: 100%; display: block') + '''</span></sc-for>
            <button type="button" aria-label="Dodaj još jednu sliku" style="width: 64px; height: 48px; border: 1.5px dashed #BDB5A6; border-radius: 6px; background: #FFFFFF; color: #5F5A52; cursor: pointer; display: flex; align-items: center; justify-content: center">''' + PLUS + '''</button></div>
          <p style="margin: 0; font-size: 12.5px; color: #5F5A52; line-height: 1.4">{{sheet.picHint}}</p>
          <sc-if value="{{sheet.isBoard}}" hint-placeholder-val="{{ false }}"><div class="c-grid2"><label class="ui-label"><span>Slika je u stvarnosti</span><input class="ui-input ui-num" value="1000 × 1500" aria-label="Stvarna veličina slike u mm"></label><label class="ui-label"><span>Površina</span><input class="ui-input" value="Mat"></label></div></sc-if>
        </div>
      </div>
      </sc-if>
      <sc-if value="{{sheet.noPic}}" hint-placeholder-val="{{ false }}">
      <button type="button" onClick="{{sheet.addPic}}" style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; height: 180px; border: 1.5px dashed #BDB5A6; border-radius: 10px; background: #FAF8F4; color: #5F5A52; cursor: pointer; font: inherit">''' + IMG + '''<strong style="font-size: 14px; color: #1C1B19">Prevuci sliku ovde ili klikni da izabereš</strong><span style="font-size: 12.5px">Ctrl+V nalepi sliku · ili <u>sa adrese (URL)</u> · PNG, JPG, WebP do 5 MB</span></button>
      </sc-if>
    </div>
    <div class="c-sec">
      <h3>Osnovno</h3>
      <label class="ui-label"><span>Naziv *</span><input class="ui-input" value="{{sheet.name}}" onInput="{{sheet.setName}}" placeholder="npr. Šarka CLIP top 110° na rub" aria-invalid="{{sheet.nameErr}}"></label>
      <div class="c-grid2">
        <label class="ui-label"><span>Šifra</span><input class="ui-input ui-num" value="{{sheet.code}}" onInput="{{sheet.setCode}}" placeholder="šifra proizvođača"></label>
        <label class="ui-label"><span>Proizvođač</span><input class="ui-input" value="{{sheet.maker}}" onInput="{{sheet.setMaker}}" placeholder="Blum, EGGER…"></label>
        <div class="ui-label"><span>Podkategorija *</span>''' + sel('sheet.subSel', 'Podkategorija') + '''</div>
        <div class="ui-label"><span>Jedinica *</span>''' + sel('sheet.unitSel', 'Jedinica') + '''</div>
      </div>
    </div>
    <sc-if value="{{sheet.hasFields}}" hint-placeholder-val="{{ true }}">
    <div class="c-sec">
      <h3>Mere i svojstva</h3>
      <div class="c-grid2"><sc-for list="{{sheet.fields}}" as="f" hint-placeholder-count="4">
        <sc-if value="{{f.isIn}}" hint-placeholder-val="{{ true }}"><label class="ui-label"><span>{{f.label}}<sc-if value="{{f.hasUnit}}" hint-placeholder-val="{{ false }}"><span style="color: #8A8378; font-weight: 400; margin-left: 4px">({{f.unit}})</span></sc-if></span><input class="{{f.mono}}" value="{{f.v}}" onInput="{{f.ch}}"></label></sc-if>
        <sc-if value="{{f.isSel}}" hint-placeholder-val="{{ false }}"><div class="ui-label"><span>{{f.label}}</span>''' + sel('f.sel', '{{f.label}}') + '''</div></sc-if>
      </sc-for></div>
    </div>
    </sc-if>
    <div class="c-sec">
      <h3>Cena</h3>
      <div class="c-grid2">
        <label class="ui-label"><span>Cena po jedinici * (RSD, bez PDV-a)</span><input class="ui-input ui-num" value="{{sheet.priceV}}" onInput="{{sheet.setPrice}}" placeholder="0,00" aria-invalid="{{sheet.priceErr}}" style="text-align: right"></label>
        <div style="display: flex; align-items: flex-end; font-size: 12.5px; color: #5F5A52; padding-bottom: 9px">Ova cena ulazi u obračun. Ako je cena kod dobavljača označena sa „koristi se“, ona je ovde.</div>
      </div>
      <sc-if value="{{sheet.hasSupRows}}" hint-placeholder-val="{{ true }}">
      <div style="border: 1px solid #DDD8CE; border-radius: 8px; overflow: hidden"><table class="c-tbl"><thead><tr><th>Dobavljač</th><th>Njegova šifra</th><th style="text-align: right">Cena</th><th>Od</th><th></th></tr></thead><tbody>
        <sc-for list="{{sheet.supRows}}" as="r" hint-placeholder-count="2"><tr><td>{{r.n}}</td><td class="c-x">{{r.code}}</td><td class="c-x" style="text-align: right">{{r.p}}</td><td class="c-x">{{r.dt}}</td><td><sc-if value="{{r.use}}" hint-placeholder-val="{{ true }}"><span class="c-badge" style="background: #E2EFE6; color: #1D4632">{{r.useT}}</span></sc-if></td></tr></sc-for>
      </tbody></table></div>
      </sc-if>
      <button type="button" class="ui-btn ui-outline ui-sm" style="align-self: flex-start">''' + PLUS + '''Dodaj cenu dobavljača</button>
    </div>
    <sc-if value="{{sheet.hasRoleField}}" hint-placeholder-val="{{ true }}">
    <div class="c-sec">
      <h3>Upotreba u obračunu''' + tip('Uloga kaže gde ga konstrukcija troši (npr. šarka: 2 po krilu). Za svaku ulogu jedan artikal je podrazumevan — njega obračun koristi.') + '''</h3>
      <div class="c-grid2" style="align-items: end">
        <div class="ui-label"><span>Uloga u konstrukciji</span>''' + sel('sheet.roleSel', 'Uloga') + '''</div>
        <label style="display: flex; align-items: center; gap: 10px; font-size: 14px; padding-bottom: 7px"><button type="button" role="switch" aria-checked="{{sheet.defOn}}" aria-label="Podrazumevano za ovu ulogu" onClick="{{sheet.toggleDef}}" style="{{sheet.defSw}}"><span style="width: 18px; height: 18px; border-radius: 50%; background: #FFFFFF; box-shadow: 0 1px 2px rgba(0,0,0,0.2)"></span></button>Podrazumevano za ovu ulogu</label>
      </div>
      <p style="margin: 0; font-size: 13px; color: #5F5A52">{{sheet.usage}}</p>
    </div>
    </sc-if>
    <div class="c-sec" style="border-bottom: 0"><h3>Napomena</h3><textarea class="ui-input" rows="2" placeholder="Interna napomena (ne ide u ponudu)" style="height: auto; resize: vertical"></textarea></div>
  </div>
  <footer style="display: flex; align-items: center; gap: 8px; padding: 14px 20px; border-top: 1px solid #DDD8CE; background: #FAF8F4">
    <sc-if value="{{sheet.isEdit}}" hint-placeholder-val="{{ true }}"><button type="button" class="ui-btn ui-ghost" onClick="{{sheet.askDel}}" style="color: #B42318">''' + TRASH + '''Obriši</button><button type="button" class="ui-btn ui-ghost" onClick="{{sheet.dup}}">''' + COPY + '''Dupliraj</button></sc-if>
    <span style="flex: 1"></span>
    <button type="button" class="ui-btn ui-outline" onClick="{{closeSheet}}">Otkaži</button>
    <button type="button" class="ui-btn ui-default" onClick="{{sheet.save}}">Sačuvaj</button>
  </footer>
</aside>
</sc-if>
<sc-if value="{{sheet.supHas}}" hint-placeholder-val="{{ false }}">
<div style="position: absolute; inset: 0; background: rgba(28,27,25,0.32); z-index: 40" onClick="{{closeSheet}}"></div>
<aside role="dialog" aria-modal="true" aria-label="{{sheet.sName}}" style="position: absolute; right: 0; top: 0; bottom: 0; width: 600px; background: #FFFFFF; z-index: 41; box-shadow: -12px 0 30px rgba(0,0,0,0.18); display: flex; flex-direction: column">
  <header style="display: flex; align-items: center; gap: 14px; padding: 18px 20px 14px; border-bottom: 1px solid #DDD8CE">
    <span style="{{sheet.sLogoStyle}}" aria-hidden="true">{{sheet.sLogo}}</span>
    <div style="flex: 1; min-width: 0"><span style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #2E6B4E">Dobavljač · izmena</span><h2 style="margin: 2px 0 0; font-size: 20px; font-weight: 600">{{sheet.sName}}</h2></div>
    <button type="button" class="ui-btn ui-ghost ui-icon" aria-label="Zatvori" onClick="{{closeSheet}}">''' + X + '''</button>
  </header>
  <div style="flex: 1; min-height: 0; overflow-y: auto">
    <div class="c-sec"><h3>Podaci</h3>
      <div class="c-grid2">
        <label class="ui-label"><span>Naziv *</span><input class="ui-input" value="{{sheet.sName}}"></label><label class="ui-label"><span>Mesto</span><input class="ui-input" value="{{sheet.sCity}}"></label>
        <label class="ui-label"><span>Kontakt osoba</span><input class="ui-input" value="{{sheet.sContact}}"></label><label class="ui-label"><span>Telefon</span><input class="ui-input" value="{{sheet.sPhone}}"></label>
        <label class="ui-label"><span>E-pošta (upiti i porudžbine)</span><input class="ui-input" value="{{sheet.sEmail}}"></label><label class="ui-label"><span>Rok isporuke (dana)</span><input class="ui-input ui-num" value="{{sheet.sLead}}"></label>
      </div>
      <label class="ui-label"><span>Dostava</span><input class="ui-input" value="{{sheet.sDelivery}}"></label>
      <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center"><span style="font-size: 14px; font-weight: 500; margin-right: 4px">Prodaje:</span><sc-for list="{{sheet.sCats}}" as="k" hint-placeholder-count="3"><span class="c-badge" style="background: #F2F8F4; color: #1D4632; font-weight: 500; font-size: 13px; padding: 3px 10px">{{k.t}}</span></sc-for></div>
    </div>
    <div class="c-sec" style="border-bottom: 0"><h3>Njegove cene · <span style="text-transform: none; letter-spacing: 0; font-weight: 400">{{sheet.sCount}}</span></h3>
      <div style="border: 1px solid #DDD8CE; border-radius: 8px; overflow: hidden"><table class="c-tbl"><tbody>
        <sc-for list="{{sheet.sItems}}" as="r" hint-placeholder-count="5"><tr><td style="width: 48px; padding: 4px 6px">''' + svgp('r.pic', 'width: 42px; height: 32px; display: block; border-radius: 4px; background: #F7F5F0') + '''</td><td>{{r.n}}<div class="c-x" style="color: #8A8378">{{r.code}}</div></td><td class="c-x" style="text-align: right; white-space: nowrap">{{r.p}}</td></tr></sc-for>
      </tbody></table></div>
      <div style="display: flex; gap: 8px"><button type="button" class="ui-btn ui-outline ui-sm" onClick="{{openImp}}">''' + UP + '''Uvezi cenovnik dobavljača</button><button type="button" class="ui-btn ui-outline ui-sm">Pošalji upit za cene</button></div>
    </div>
  </div>
  <footer style="display: flex; align-items: center; gap: 8px; padding: 14px 20px; border-top: 1px solid #DDD8CE; background: #FAF8F4"><button type="button" class="ui-btn ui-ghost" style="color: #B42318">''' + TRASH + '''Obriši</button><span style="flex: 1"></span><button type="button" class="ui-btn ui-outline" onClick="{{closeSheet}}">Otkaži</button><button type="button" class="ui-btn ui-default" onClick="{{closeSheet}}">Sačuvaj</button></footer>
</aside>
</sc-if>'''

DIALOGS = '''<sc-if value="{{confirmClose}}" hint-placeholder-val="{{ false }}"><div style="position: absolute; inset: 0; background: rgba(28,27,25,0.4); z-index: 60; display: flex; align-items: center; justify-content: center"><div role="alertdialog" aria-label="Odbaci izmene" class="ui-card" style="width: 420px; padding: 20px; display: flex; flex-direction: column; gap: 12px"><h2 style="margin: 0; font-size: 18px">Odbaci izmene?</h2><p style="margin: 0; font-size: 14px; color: #5F5A52">Izmene ovog artikla nisu sačuvane.</p><div style="display: flex; justify-content: flex-end; gap: 8px"><button type="button" class="ui-btn ui-outline" onClick="{{keep}}">Nastavi izmenu</button><button type="button" class="ui-btn ui-default" onClick="{{discard}}" style="background: #B42318">Odbaci</button></div></div></div></sc-if>
<sc-if value="{{confirmDel}}" hint-placeholder-val="{{ false }}"><div style="position: absolute; inset: 0; background: rgba(28,27,25,0.4); z-index: 60; display: flex; align-items: center; justify-content: center"><div role="alertdialog" aria-label="Brisanje" class="ui-card" style="width: 460px; padding: 20px; display: flex; flex-direction: column; gap: 12px"><h2 style="margin: 0; font-size: 18px">Obrisati artikal?</h2><p style="margin: 0; font-size: 14px; color: #5F5A52; line-height: 1.45">{{delT}}</p><div style="display: flex; justify-content: flex-end; gap: 8px"><button type="button" class="ui-btn ui-outline" onClick="{{noDel}}">Otkaži</button><sc-if value="{{delInUse}}" hint-placeholder-val="{{ true }}"><button type="button" class="ui-btn ui-default" onClick="{{doArch}}">Arhiviraj</button></sc-if><button type="button" class="ui-btn ui-outline" onClick="{{doDel}}" style="color: #B42318; border-color: #F0B08C">Ipak obriši</button></div></div></div></sc-if>
<sc-if value="{{hasToast}}" hint-placeholder-val="{{ false }}"><div role="status" style="position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 70; display: flex; align-items: center; gap: 14px; background: #1F2B24; color: #FFFFFF; border-radius: 8px; padding: 10px 12px 10px 16px; box-shadow: 0 8px 24px rgba(0,0,0,0.25); font-size: 14px">{{toast}}<button type="button" onClick="{{undo}}" style="border: 0; background: transparent; color: #8CC5A2; font: 600 14px 'IBM Plex Sans'; cursor: pointer">Poništi</button><button type="button" aria-label="Zatvori" onClick="{{hideToast}}" style="border: 0; background: transparent; color: #BDB6AA; cursor: pointer; display: flex">''' + X + '''</button></div></sc-if>'''

IMPORT = '''<sc-if value="{{imp.open}}" hint-placeholder-val="{{ false }}">
<div style="position: absolute; inset: 0; background: rgba(28,27,25,0.42); z-index: 50; display: flex; align-items: flex-start; justify-content: center; padding-top: 40px" onClick="{{closePop}}">
<section role="dialog" aria-modal="true" aria-labelledby="imp-h" style="width: 980px; max-height: calc(100% - 80px); background: #FFFFFF; border-radius: 12px; box-shadow: 0 20px 50px rgba(0,0,0,0.28); display: flex; flex-direction: column; overflow: hidden">
  <header style="display: flex; align-items: center; gap: 12px; padding: 16px 20px; border-bottom: 1px solid #DDD8CE">
    <h2 id="imp-h" style="margin: 0; font-size: 20px; font-weight: 600; flex: 1">Uvoz u katalog</h2>
    <button type="button" class="ui-btn ui-ghost ui-icon" aria-label="Zatvori" onClick="{{imp.close}}">''' + X + '''</button>
  </header>
  <nav aria-label="Koraci uvoza" style="display: flex; align-items: center; gap: 10px; padding: 12px 20px; border-bottom: 1px solid #EFEBE4; background: #FAF8F4">
    <sc-for list="{{imp.steps}}" as="s" hint-placeholder-count="4"><span aria-current="{{s.cur}}" style="display: inline-flex; align-items: center; gap: 8px"><span style="{{s.dotStyle}}"><sc-if value="{{s.done}}" hint-placeholder-val="{{ false }}">''' + CHECK_SVG + '''</sc-if><sc-if value="{{s.notDone}}" hint-placeholder-val="{{ true }}">{{s.n}}</sc-if></span><span style="{{s.tStyle}}">{{s.t}}</span></span><sc-if value="{{s.sep}}" hint-placeholder-val="{{ true }}"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" style="flex: none"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="#A59D90" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg></sc-if></sc-for>
  </nav>
  <div style="flex: 1; min-height: 0; overflow-y: auto; padding: 18px 20px; display: flex; flex-direction: column; gap: 14px">
    <sc-if value="{{imp.step1}}" hint-placeholder-val="{{ true }}">
      <div style="display: flex; align-items: flex-end; gap: 12px"><div class="ui-label" style="width: 280px"><span>Šta uvoziš</span>''' + sel('imp.secSel', 'Šta uvoziš') + '''</div>
        <span style="flex: 1"></span><button type="button" class="ui-btn ui-outline">''' + DOWN + '''Preuzmi šablon CSV</button><button type="button" class="ui-btn ui-outline">''' + DOWN + '''Preuzmi šablon Excel</button></div>
      <div class="ui-alert ui-okay" style="display: flex; gap: 18px; flex-wrap: wrap"><span><strong>Kodiranje</strong> UTF-8</span><span><strong>Razdvajač</strong> ; (prepoznaje i ,)</span><span><strong>Decimale</strong> zarez ili tačka</span><span><strong>Cene</strong> u dinarima bez PDV-a, npr. 1240,00</span><span><strong>Slike</strong> ime fajla u ZIP-u ili https adresa</span></div>
      <h3 style="margin: 4px 0 0; font-size: 15px">Kolone fajla „{{imp.file}}“ — redom, * je obavezno</h3>
      <div style="border: 1px solid #DDD8CE; border-radius: 8px; overflow: hidden"><table class="c-tbl"><thead><tr><th>Kolona</th><th>Obavezno</th><th>Format</th><th>Primer</th></tr></thead><tbody>
        <sc-for list="{{imp.cols}}" as="c" hint-placeholder-count="8"><tr><td class="c-x" style="{{c.nStyle}}">{{c.n}}</td><td>{{c.req}}</td><td style="color: #5F5A52">{{c.fmt}}</td><td class="c-x">{{c.ex}}</td></tr></sc-for>
      </tbody></table></div>
      <h3 style="margin: 4px 0 0; font-size: 15px">Kako izgleda u Excelu (prva 3 reda šablona)</h3>
      <div style="border: 1px solid #DDD8CE; border-radius: 8px; overflow-x: auto"><table class="c-tbl" style="font-family: 'IBM Plex Mono', monospace; font-size: 12px"><thead><tr><sc-for list="{{imp.head}}" as="h" hint-placeholder-count="8"><th style="font-family: 'IBM Plex Mono', monospace">{{h.n}}</th></sc-for></tr></thead><tbody>
        <sc-for list="{{imp.rows}}" as="r" hint-placeholder-count="3"><tr><sc-for list="{{r.c}}" as="v" hint-placeholder-count="8"><td style="white-space: nowrap">{{v.v}}</td></sc-for></tr></sc-for>
      </tbody></table></div>
    </sc-if>
    <sc-if value="{{imp.step2}}" hint-placeholder-val="{{ false }}">
      <div style="display: grid; grid-template-columns: 1.4fr 1fr; gap: 14px">
        <div style="border: 1.5px dashed #8CC5A2; border-radius: 10px; background: #F2F8F4; padding: 26px; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center">''' + ic('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6', 36) + '''<strong style="font-size: 15px">{{imp.fname}}</strong><span style="font-size: 13px; color: #5F5A52">{{imp.fmeta}}</span><button type="button" class="ui-btn ui-outline ui-sm">Izaberi drugi fajl</button></div>
        <div style="border: 1.5px dashed #BDB5A6; border-radius: 10px; background: #FAF8F4; padding: 26px; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; color: #5F5A52">''' + IMG + '''<strong style="font-size: 14px; color: #1C1B19">Slike (nije obavezno)</strong><span style="font-size: 13px">ZIP sa slikama — imena fajlova kao u koloni „slika“</span><button type="button" class="ui-btn ui-outline ui-sm">Dodaj ZIP</button></div>
      </div>
      <p style="margin: 0; font-size: 13px; color: #5F5A52">CSV ili Excel (.xlsx — uzima se prvi list). Ništa se ne menja dok ne potvrdiš u koraku 4.</p>
    </sc-if>
    <sc-if value="{{imp.step3}}" hint-placeholder-val="{{ false }}">
      <p style="margin: 0; font-size: 14px; color: #3D3A35">Kolone su uparene po nazivu. Proveri — za kolonu koja ne treba izaberi „— ne uvozi —“.</p>
      <div style="border: 1px solid #DDD8CE; border-radius: 8px; overflow: visible"><table class="c-tbl"><thead><tr><th>Kolona u fajlu</th><th style="width: 280px">Polje u Kroju</th><th>Prvi red</th><th></th></tr></thead><tbody>
        <sc-for list="{{imp.mapRows}}" as="m" hint-placeholder-count="8"><tr><td class="c-x">{{m.file}}</td><td>''' + sel('m.sel', 'Polje') + '''</td><td class="c-x" style="color: #5F5A52">{{m.ex}}</td><td style="font-size: 12.5px; {{m.autoStyle}}">{{m.auto}}</td></tr></sc-for>
      </tbody></table></div>
    </sc-if>
    <sc-if value="{{imp.step4}}" hint-placeholder-val="{{ false }}">
      <div style="display: flex; gap: 10px">
        <div class="ui-card" style="flex: 1; padding: 12px 14px; display: flex; flex-direction: column; gap: 2px"><span style="font-size: 13px; color: #5F5A52">Novo</span><strong class="c-x" style="font-size: 24px; color: #1D4632">{{imp.cNew}}</strong></div>
        <div class="ui-card" style="flex: 1; padding: 12px 14px; display: flex; flex-direction: column; gap: 2px"><span style="font-size: 13px; color: #5F5A52">Izmena cene ili podataka</span><strong class="c-x" style="font-size: 24px; color: #7A5300">{{imp.cUpd}}</strong></div>
        <div class="ui-card" style="flex: 1; padding: 12px 14px; display: flex; flex-direction: column; gap: 2px; border-color: #F0B08C"><span style="font-size: 13px; color: #7C2D0A">Greška — preskače se</span><strong class="c-x" style="font-size: 24px; color: #7C2D0A">{{imp.cErr}}</strong></div>
      </div>
      <div style="border: 1px solid #DDD8CE; border-radius: 8px; overflow: hidden"><table class="c-tbl"><thead><tr><th>Status</th><th>Šifra</th><th>Naziv</th><th style="text-align: right">Stara cena</th><th style="text-align: right">Nova cena</th><th>Napomena</th></tr></thead><tbody>
        <sc-for list="{{imp.checkRows}}" as="r" hint-placeholder-count="6"><tr><td><span style="{{r.stStyle}}">{{r.st}}</span></td><td class="c-x">{{r.code}}</td><td>{{r.name}}</td><td class="c-x" style="text-align: right; color: #8A8378">{{r.old}}</td><td class="c-x" style="text-align: right; font-weight: 600">{{r.nw}}</td><td style="font-size: 12.5px; color: #7C2D0A">{{r.note}}</td></tr></sc-for>
      </tbody></table></div>
      <div style="display: flex; align-items: center; gap: 12px"><span style="font-size: 14px">Artikli kojih nema u fajlu:</span><div role="radiogroup" aria-label="Artikli kojih nema u fajlu" class="ui-tabs ui-sm" style="width: 300px"><sc-for list="{{imp.archOpts}}" as="o" hint-placeholder-count="2"><button type="button" role="radio" class="ui-tab" aria-checked="{{o.sel}}" onClick="{{o.pick}}">{{o.t}}</button></sc-for></div></div>
    </sc-if>
  </div>
  <footer style="display: flex; align-items: center; gap: 8px; padding: 14px 20px; border-top: 1px solid #DDD8CE; background: #FAF8F4">
    <span style="font-size: 12.5px; color: #5F5A52">Ceo uvoz se može poništiti jednim klikom posle primene.</span><span style="flex: 1"></span>
    <button type="button" class="ui-btn ui-outline" onClick="{{imp.close}}">Otkaži</button>
    <sc-if value="{{imp.notFirst}}" hint-placeholder-val="{{ false }}"><button type="button" class="ui-btn ui-outline" onClick="{{imp.back}}">Nazad</button></sc-if>
    <sc-if value="{{imp.notLast}}" hint-placeholder-val="{{ true }}"><button type="button" class="ui-btn ui-default" onClick="{{imp.next}}">Dalje</button></sc-if>
    <sc-if value="{{imp.last}}" hint-placeholder-val="{{ false }}"><button type="button" class="ui-btn ui-default" onClick="{{imp.apply}}">{{imp.applyT}}</button></sc-if>
  </footer>
</section>
</div>
</sc-if>'''

BODY = '''<div class="{{helpClass}}" style="font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 1000px; display: flex; flex-direction: column; position: relative; overflow: hidden" onClick="{{closePop}}">
''' + HDR + '''
<div style="flex: 1; display: grid; grid-template-columns: 250px minmax(0, 1fr); min-height: 0">
  <nav aria-label="Radionica" style="background: #FFFFFF; border-right: 1px solid #DDD8CE; padding: 16px 12px; display: flex; flex-direction: column; gap: 2px">
    <div style="padding: 10px 10px 4px; font-size: 11.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #5F5A52">Katalog i cene</div>
    <sc-for list="{{nav}}" as="i" hint-placeholder-count="8"><button type="button" class="k-mi" aria-current="{{i.cur}}" onClick="{{i.pick}}" style="{{i.style}}"><span style="flex: 1">{{i.t}}</span><span class="c-x" style="font-size: 11.5px; color: #8A8378">{{i.n}}</span></button></sc-for>
    <div style="padding: 14px 10px 4px; font-size: 11.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #5F5A52">Podešavanja</div>
    <a href="Standardi.dc.html" class="k-mi">Podrazumevane mere</a><a href="ProfilRadionice.dc.html" class="k-mi">Profil radionice</a><a href="ProfilRadionice.dc.html" class="k-mi">Korisnici i uloge</a><a href="Pretplata.dc.html" class="k-mi">Paket i dodaci</a><a href="AIPodesavanja.dc.html" class="k-mi">AI asistent</a>
    <div style="margin-top: 12px; padding: 10px; border-top: 1px solid #EEEAE2; display: flex; align-items: center; gap: 10px">
      <span style="flex: 1; display: flex; flex-direction: column"><span style="font-size: 14px; font-weight: 500">Pomoć na ekranu</span><span style="font-size: 12px; color: #5F5A52">oznake i i saveti</span></span>
      <button type="button" role="switch" aria-checked="{{helpStr}}" aria-label="Pomoć na ekranu" onClick="{{toggleHelp}}" style="{{sw}}"><span style="{{knob}}"></span></button>
    </div>
  </nav>
  <main style="padding: 22px 28px 90px; display: flex; flex-direction: column; gap: 14px; min-width: 0">
    <div style="display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap">
      <div style="flex: 1; min-width: 300px"><h1 style="margin: 0; font-size: 28px; display: flex; align-items: center; gap: 10px">{{secTitle}} <span class="c-x" style="font-size: 15px; color: #8A8378; font-weight: 500">{{secCount}}</span></h1><p style="margin: 4px 0 0; font-size: 14.5px; color: #5F5A52">{{secText}}</p></div>
      <sc-if value="{{isRules}}" hint-placeholder-val="{{ false }}"><span></span></sc-if>
      <button type="button" class="ui-btn ui-outline" onClick="{{openImp}}">''' + UP + '''Uvezi</button>
      <button type="button" class="ui-btn ui-outline">''' + DOWN + '''Izvezi</button>
      <button type="button" class="ui-btn ui-default" onClick="{{add}}">''' + PLUS + '''Dodaj</button>
    </div>
    <sc-if value="{{hasMissing}}" hint-placeholder-val="{{ false }}"><div class="ui-alert ui-warn">{{missingT}}</div></sc-if>
    <sc-if value="{{isList}}" hint-placeholder-val="{{ true }}">
    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
      <div class="ui-search" style="width: 340px">''' + SEARCH + '''<input class="ui-input" type="search" value="{{q}}" onInput="{{setQ}}" placeholder="{{qPh}}" aria-label="Pretraga"></div>
      ''' + sel('supSel', 'Dobavljač') + sel('sortSel', 'Redosled') + '''
      <span style="flex: 1"></span>
      <div role="radiogroup" aria-label="Prikaz" class="ui-tabs" style="width: 200px"><sc-for list="{{views}}" as="o" hint-placeholder-count="2"><button type="button" role="radio" class="ui-tab" aria-checked="{{o.sel}}" onClick="{{o.pick}}">{{o.t}}</button></sc-for></div>
    </div>
    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap">
      <sc-for list="{{chips}}" as="c" hint-placeholder-count="5"><button type="button" class="c-pill" aria-pressed="{{c.sel}}" onClick="{{c.pick}}">{{c.t}} <span>{{c.n}}</span></button></sc-for>
      <span class="ui-vsep" style="height: 24px; margin: 0 6px"></span>
      <sc-for list="{{flts}}" as="c" hint-placeholder-count="4"><button type="button" class="c-pill" aria-pressed="{{c.sel}}" onClick="{{c.pick}}">{{c.t}}</button></sc-for>
    </div>
    <sc-if value="{{empty}}" hint-placeholder-val="{{ false }}"><div style="border: 1.5px dashed #BDB5A6; border-radius: 12px; padding: 40px; display: flex; flex-direction: column; align-items: center; gap: 10px; color: #5F5A52">''' + IMG + '''<strong style="color: #1C1B19; font-size: 16px">{{emptyT}}</strong><span style="font-size: 14px">Dodaj prvi artikal ili uvezi cenovnik.</span><div style="display: flex; gap: 8px"><button type="button" class="ui-btn ui-default" onClick="{{add}}">''' + PLUS + '''Dodaj</button><button type="button" class="ui-btn ui-outline" onClick="{{openImp}}">''' + UP + '''Uvezi</button></div></div></sc-if>
    <sc-if value="{{paleta}}" hint-placeholder-val="{{ true }}">
      <sc-for list="{{groups}}" as="g" hint-placeholder-count="3">
        <section style="display: flex; flex-direction: column; gap: 10px">
          <h2 style="margin: 6px 0 0; font-size: 15px; font-weight: 600">{{g.t}}<span class="c-x" style="color: #8A8378; font-weight: 400; margin-left: 8px">{{g.n}}</span></h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 12px"><sc-for list="{{g.cards}}" as="c" hint-placeholder-count="4">''' + CARD + '''</sc-for></div>
        </section>
      </sc-for>
    </sc-if>
    <sc-if value="{{tabela}}" hint-placeholder-val="{{ false }}"><sc-if value="{{notEmpty}}" hint-placeholder-val="{{ true }}">
      <div style="background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; overflow: hidden"><table class="c-tbl"><thead><tr><th style="width: 34px"><button type="button" class="c-chk" role="checkbox" aria-checked="{{allChk}}" aria-label="Izaberi sve" onClick="{{toggleAll}}" style="position: static; opacity: 1"></button></th><th></th><th>Naziv · šifra</th><th>Proizvođač</th><th>Podkategorija</th><th>Podrazumevano za</th><th>Dobavljač</th><th style="text-align: right">Cena (RSD)</th><th>Jed.</th></tr></thead>
      <tbody><sc-for list="{{rows}}" as="c" hint-placeholder-count="8">''' + ROW + '''</sc-for></tbody></table></div>
    </sc-if></sc-if>
    </sc-if>
    <sc-if value="{{isSup}}" hint-placeholder-val="{{ false }}">
      <div class="ui-search" style="width: 340px">''' + SEARCH + '''<input class="ui-input" type="search" value="{{q}}" onInput="{{setQ}}" placeholder="{{qPh}}" aria-label="Pretraga"></div>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px"><sc-for list="{{sups}}" as="s" hint-placeholder-count="3">''' + SUPCARD + '''</sc-for></div>
    </sc-if>
    <sc-if value="{{isRules}}" hint-placeholder-val="{{ false }}">
      <div class="ui-card" style="padding: 20px; display: flex; flex-direction: column; gap: 16px; max-width: 640px">
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px"><sc-for list="{{rules}}" as="r" hint-placeholder-count="3"><label class="ui-label"><span>{{r.l}} ({{r.u}})</span><input class="ui-input ui-num" value="{{r.v}}" style="text-align: right"></label></sc-for></div>
        <div class="ui-label"><span>Zaokruživanje ploča u obračunu</span><div role="radiogroup" aria-label="Zaokruživanje" class="ui-tabs" style="width: 360px"><sc-for list="{{roundOpts}}" as="o" hint-placeholder-count="3"><button type="button" role="radio" class="ui-tab" aria-checked="{{o.sel}}">{{o.t}}</button></sc-for></div></div>
        <div class="ui-alert ui-okay">Kada se cena promeni: postojeće ponude zadržavaju cene iz trenutka slanja; novi obračuni koriste nove cene. Istorija promena je u svakom artiklu.</div>
        <div><button type="button" class="ui-btn ui-default">Sačuvaj</button></div>
      </div>
    </sc-if>
  </main>
</div>
<sc-if value="{{nChk}}" hint-placeholder-val="{{ false }}"><div role="toolbar" aria-label="Izabrani artikli" style="position: absolute; left: calc(250px + 50%); transform: translateX(-62%); bottom: 20px; z-index: 30; display: flex; align-items: center; gap: 6px; background: #1F2B24; color: #FFFFFF; border-radius: 10px; padding: 8px 10px 8px 16px; box-shadow: 0 8px 24px rgba(0,0,0,0.25)"><strong style="font-size: 14px; margin-right: 8px; white-space: nowrap">{{chkT}}</strong>
  <button type="button" class="ui-btn ui-sm" onClick="{{bulkPct}}" style="background: #2A3A31; color: #FFFFFF">Promeni cenu ±%</button><button type="button" class="ui-btn ui-sm" style="background: #2A3A31; color: #FFFFFF">Dodeli dobavljača</button><button type="button" class="ui-btn ui-sm" onClick="{{bulkArch}}" style="background: #2A3A31; color: #FFFFFF">Arhiviraj</button><button type="button" class="ui-btn ui-sm" onClick="{{bulkArch}}" style="background: #2A3A31; color: #F7A58A">Obriši</button>
  <button type="button" class="ui-btn ui-sm ui-icon" aria-label="Poništi izbor" onClick="{{clearChk}}" style="background: transparent; color: #BDB6AA">''' + X + '''</button></div></sc-if>
''' + SHEET + IMPORT + DIALOGS + '''
</div>'''

def page(title, init, h=1000):
    head = HEAD.replace('<title>Prostor — 2D editor</title>', '<title>%s</title>' % title).replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    js = '\n'.join(open(os.path.dirname(os.path.abspath(__file__)) + '/' + f).read() for f in ('data.js', 'pic.js'))
    js += '\nvar TEMPLATES = ' + json.dumps(TEMPLATES, ensure_ascii=False, separators=(',', ':')) + ';\nvar INIT = ' + json.dumps(init) + ';\n' + open(os.path.dirname(os.path.abspath(__file__)) + '/logic.js').read()
    return (head + ACSS + CSS + '</style>\n</helmet>\n' + BODY + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":%d}}\'>\n' % h + js + '\n</script>\n</body>\n</html>\n')

BOARDS = [
    ('Katalog', 'Katalog i cene · Okov (paleta)', {'sec': 'okov'}),
    ('KatalogTabela', 'Katalog i cene · Ploče (tabela, izbor više)', {'sec': 'ploce', 'view': 'tabela', 'chk': {'p2': 1, 'p4': 1}}),
    ('KatalogArtikal', 'Katalog i cene · artikal (izmena šarke)', {'sec': 'okov', 'sheetId': 'o1'}),
    ('KatalogNovi', 'Katalog i cene · novi artikal (bez slike)', {'sec': 'okov', 'sub': 'vodjica', 'newSheet': True}),
    ('KatalogUvoz', 'Katalog i cene · uvoz, korak 1 (šablon)', {'sec': 'okov', 'imp': 1}),
    ('KatalogUvozProvera', 'Katalog i cene · uvoz, korak 4 (provera)', {'sec': 'okov', 'imp': 4}),
    ('KatalogDobavljaci', 'Katalog i cene · Dobavljači', {'sec': 'dobavljaci', 'sheet': None, 'supOpen': 's1'}),
]
if __name__ == '__main__':
    for name, title, init in BOARDS:
        open(R + 'design/%s.dc.html' % name, 'w').write(page('Kroj — ' + title, init))
    print('ok', len(BOARDS))
