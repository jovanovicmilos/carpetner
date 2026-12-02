"""Elementi v2 (Claude Code request 2026-12-02, docs/CLAUDE_DESIGN_REQUESTS.md "Elementi — redraw Element / ElementMnogo"):
rail = units only (◆ = own front decor), actions (konfigurator · šablon · potvrdi) in the Konstrukcija header next to Crtež / 3D,
Dekor fronte (Kao grupa / ◆), Slepi deo, drawer slide rules, Leđa → Poleđina.
Base = Element.dc.html at commit 16b1eb8 (before v2), so this re-runs: python3 design/src/element/v2.py
Writes design/Element.dc.html (D2), design/ElementMnogo.dc.html (25 units, G1 own decor) and design/ElementStanja.dc.html."""
import os, sys, re, subprocess
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
sys.path.insert(0, R + 'design/src/icons'); import icons as I
sys.path.insert(0, os.path.dirname(__file__)); import rail as RL

BASE = subprocess.run(['git', '-C', R, 'show', '16b1eb8:design/Element.dc.html'], capture_output=True, text=True, check=True).stdout

CHECK = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="{{act.cFill}}" stroke="currentColor" stroke-width="1.8"></circle><path d="M8 12.3l2.7 2.7L16 9.6" fill="none" stroke="{{act.cTick}}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"></path></svg>'
CSS = '''.e-own{font-size:10px;margin-left:1px}
.e-ab{position:relative;box-sizing:border-box;width:36px;height:36px;flex:none;display:inline-flex;align-items:center;justify-content:center;padding:0;border:1px solid #DDD8CE;border-radius:6px;background:#FFFFFF;color:#1C1B19;box-shadow:0 1px 2px rgba(28,27,25,.05);cursor:pointer;text-decoration:none}
.e-ab:hover{background:#F3F1EC}
.e-ab[aria-disabled="true"]{color:#B5AFA5;border-color:#E8E4DC;box-shadow:none;cursor:not-allowed}
.e-ab[aria-disabled="true"]::after{white-space:normal;width:250px;line-height:1.4}
.e-ab.e-todo{border-color:#2E6B4E;color:#2E6B4E}
.e-ab.e-done{border-color:#2E6B4E;background:#2E6B4E;color:#FFFFFF}
.e-ab::after{content:attr(data-tip);position:absolute;top:calc(100% + 8px);right:0;background:#1F2B24;color:#F3F1EC;font:500 12.5px 'IBM Plex Sans',sans-serif;padding:6px 9px;border-radius:6px;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .12s;z-index:80}
.e-ab:hover::after,.e-ab:focus-visible::after,.e-ab.e-show::after{opacity:1}
.e-ab[aria-disabled="true"]::after{opacity:0}
.e-ab[aria-disabled="true"]:hover::after,.e-ab[aria-disabled="true"].e-show::after{opacity:1}
.e-tabs{display:inline-flex;gap:2px;padding:3px;background:#EEEAE2;border-radius:8px}
.e-tab{font:inherit;font-size:13px;min-height:30px;padding:0 12px;border:0;border-radius:6px;background:transparent;color:#5F5A52;cursor:pointer}
.e-tab[aria-selected="true"]{background:#FFFFFF;color:#1C1B19;font-weight:600;box-shadow:0 1px 2px rgba(28,27,25,.12)}
'''

HEADER = '''<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px">
        <h2 style="margin: 0; font-size: 16px; display: flex; align-items: center">{{act.title}}%(tip)s</h2>
        <div style="display: flex; align-items: center; gap: 8px">
          <a href="Konfigurator.dc.html" class="e-ab" aria-label="Otvori u konfiguratoru" data-tip="Otvori u konfiguratoru">%(konf)s</a>
          <button type="button" class="e-ab" aria-label="Sačuvaj kao šablon" data-tip="Sačuvaj kao šablon" onClick="{{openTpl}}">%(sac)s</button>
          <button type="button" class="{{act.cClass}}" aria-pressed="{{act.conf}}" aria-label="{{act.cLabel}}" data-tip="{{act.cTip}}" onClick="{{act.toggle}}">%(chk)s</button>
          <div role="tablist" aria-label="Prikaz elementa" class="e-tabs"><button type="button" role="tab" class="e-tab" aria-selected="{{act.drawSel}}" onClick="{{act.toDraw}}">Crtež</button><button type="button" role="tab" class="e-tab" aria-selected="{{act.d3Sel}}" onClick="{{act.to3d}}">3D</button></div>
        </div>
      </div>
      <sc-if value="{{act.isDraw}}" hint-placeholder-val="{{ true }}">'''

D3 = '''</sc-if>
      <sc-if value="{{act.is3d}}" hint-placeholder-val="{{ false }}">
        <div style="position: relative; height: 380px; border-radius: 8px; background: linear-gradient(#F7F5F0, #ECE8E0); display: flex; align-items: center; justify-content: center">
          <svg viewBox="0 0 300 260" width="300" height="260" aria-label="3D prikaz elementa" role="img"><path d="M70 90 L170 60 L250 90 L150 120 Z" fill="#E7DCC9" stroke="#1C1B19"/><path d="M70 90 L150 120 L150 230 L70 200 Z" fill="#D1CDCA" stroke="#1C1B19"/><path d="M150 120 L250 90 L250 200 L150 230 Z" fill="#EADBC4" stroke="#1C1B19"/><path d="M110 105 L110 215" stroke="#1C1B19"/></svg>
          <div style="position: absolute; right: 12px; bottom: 12px; display: flex; gap: 8px"><button type="button" style="font: inherit; font-size: 13px; min-height: 32px; padding: 0 10px; border: 1px solid #DDD8CE; border-radius: 6px; background: #FFFFFF">Otvori</button><button type="button" style="font: inherit; font-size: 13px; min-height: 32px; padding: 0 10px; border: 1px solid #DDD8CE; border-radius: 6px; background: #FFFFFF">Rasklopi</button></div>
        </div>
      </sc-if>'''

LBL = 'display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #5F5A52'
SELS = 'font: inherit; font-size: 14px; padding: 9px 8px; border: 1px solid #DDD8CE; border-radius: 6px; color: #1C1B19; background: #FFFFFF'
DECOR = ('<div style="' + LBL + '; grid-column: span 1"><span style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap">Dekor fronte<sc-if value="{{dec.own}}" hint-placeholder-val="{{ false }}"><span style="font-size: 11.5px; padding: 1px 7px; border-radius: 999px; background: #EEEAE2; color: #1C1B19">◆ sopstveni dekor</span></sc-if></span>'
         '<sc-if value="{{dec.notOwn}}" hint-placeholder-val="{{ true }}"><select aria-label="Dekor fronte" onChange="{{dec.change}}" style="' + SELS + '"><sc-for list="{{dec.optsG}}" as="o" hint-placeholder-count="4"><option value="{{o.v}}">{{o.t}}</option></sc-for></select></sc-if>'
         '<sc-if value="{{dec.own}}" hint-placeholder-val="{{ false }}"><select aria-label="Dekor fronte" onChange="{{dec.change}}" style="' + SELS + '"><sc-for list="{{dec.optsO}}" as="o" hint-placeholder-count="4"><option value="{{o.v}}">{{o.t}}</option></sc-for></select></sc-if>'
         '<span style="font-size: 12px; line-height: 1.4; color: #5F5A52">{{dec.note}}</span></div>')
SLIDE = ('''<sc-if value="{{hasDrawers}}" hint-placeholder-val="{{ false }}">
        <label style="''' + LBL + '''">Klizač fioke (cela kuhinja)<select style="''' + SELS + '''"><option>GTV · Versalite H45</option><option>Blum · Tandembox antaro</option><option>Hettich · InnoTech Atira</option></select></label>
        <label style="''' + LBL + '''">Rezerva dubine iza klizača (mm)<input type="text" inputMode="numeric" value="60" style="font-family: 'IBM Plex Mono', monospace; font-size: 15px; padding: 9px 10px; border: 1px solid #DDD8CE; border-radius: 6px; color: #1C1B19"></label>
        <p style="grid-column: 1 / -1; margin: 0; font-size: 13px; color: #5F5A52">GTV Versalite H45 500 mm · sanduk 554 × 490 spolja, 522 unutra</p>
      </sc-if>''')

JS_ACT = r'''
    if (st.view === undefined) { st.view = 'draw'; st.conf = CONF0; st.own = OWN0; }
    var grp = k === 'wall' ? 'Gornji' : k === 'tall' ? 'Visoki' : 'Donji';
    var act = { title: st.view === 'draw' ? 'Konstrukcija — pogled spreda i presek' : 'Konstrukcija — 3D', isDraw: st.view === 'draw', is3d: st.view === '3d',
      drawSel: st.view === 'draw' ? 'true' : 'false', d3Sel: st.view === '3d' ? 'true' : 'false',
      toDraw: function () { self.setState({ view: 'draw' }); }, to3d: function () { self.setState({ view: '3d' }); },
      conf: st.conf ? 'true' : 'false', cClass: 'e-ab ' + (st.conf ? 'e-done' : 'e-todo'), cFill: st.conf ? '#FFFFFF' : 'none', cTick: st.conf ? '#2E6B4E' : 'currentColor',
      cLabel: st.conf ? UNIT + ' potvrđen' : 'Potvrdi konstrukciju ' + UNIT,
      cTip: st.conf ? UNIT + ': konstrukcija je potvrđena — klik poništava' : 'Potvrdi konstrukciju ' + UNIT + ' (korak 4 · Elementi)',
      toggle: function () { self.setState({ conf: !st.conf }); } };
    var GRPDEC = 'Iverica 18 siva U708', BOARDS = ['Iverica 18 siva U708', 'Iverica 18 bela W980', 'Iverica 18 hrast Bardolino H1145', 'Iverica 18 antracit U961', 'MDF lakirani (RAL)'];
    var all = [['grupa', 'Kao grupa · ' + grp + ' — ' + GRPDEC]].concat(BOARDS.map(function (b) { return [b, b]; }));
    var ord = function (c) { return all.filter(function (o) { return o[0] === c; }).concat(all.filter(function (o) { return o[0] !== c; })).map(function (o) { return { v: o[0], t: o[1] }; }); };
    var dec = { own: !!st.own, notOwn: !st.own, optsG: ord('grupa'), optsO: ord(OWNDEC),
      note: st.own ? 'Ovaj element ima svoj dekor; promena dekora grupe ga ne menja. Ide u krojnu listu i ponudu posebno.' : 'Prati dekor grupe ' + grp + '. Promena grupe (3D → Izgled za kupca → Fronte) menja i ovaj element.',
      change: function (e) { var v = e.target.value; if (v !== 'grupa') OWNDEC = v; self.setState({ own: v !== 'grupa' }); setTimeout(function () { document.querySelectorAll('select[aria-label="Dekor fronte"]').forEach(function (x) { x.value = v; }); }, 0); } };
'''

def page(unit, conf, own, owndec, init, cur, groups, title=None, head=None):
    s = BASE
    # rail: units only
    a = s.index('<nav aria-label="Elementi projekta" class="r-rail"'); b = s.index('</nav>', a) + 6
    s = s[:a] + rail(groups, cur, {cur} if own else set()) + s[b:]
    s = s.replace('a.r-ib{text-decoration:none}\n', 'a.r-ib{text-decoration:none}\n' + CSS, 1)
    assert CSS in s
    # card header
    m = re.search(r'<h2 style="margin: 0 0 12px; font-size: 16px">Konstrukcija — pogled spreda i presek(<button type="button" class="k-tip.*?</button>)</h2>', s)
    s = s[:m.start()] + HEADER % {'tip': m.group(1), 'konf': I.svg('konfigurator'), 'sac': I.svg('sacuvaj'), 'chk': CHECK} + s[m.end():]
    a = s.index('</svg>\n    </section>', m.start())
    s = s[:a + 6] + '\n      ' + D3 + s[a + 6:]
    # Leđa → Poleđina
    s = s.replace('<text x="584" y="270" font-size="11" fill="#1C1B19">4 leđa<', '<text x="638" y="270" text-anchor="end" font-size="11" fill="#1C1B19">4 poleđina<').replace('<td style="padding: 10px">Leđa</td>', '<td style="padding: 10px">Poleđina</td>').replace('Klamerica za leđa', 'Klamerica za poleđinu')
    s = s.replace('<span style="display: flex; align-items: center">Leđa<button', '<span style="display: flex; align-items: center">Poleđina<button')
    s = s.replace('u bokovima i dnu, 10 mm od zadnje ivice; leđa', 'u bokovima i dnu, 10 mm od zadnje ivice; poleđina').replace('Iverica 18 upuštena: leđa', 'Iverica 18 upuštena: poleđina').replace('kako idu dno i leđa', 'kako idu dno i poleđina')
    s = s.replace('sa leđima i izrezom', 'sa poleđinom i izrezom')
    # materials row: Fronte → Dekor fronte, Leđa → Poleđina
    m = re.search(r'<label style="[^"]*">Fronte<select.*?</select></label>', s); s = s[:m.start()] + DECOR + s[m.end():]
    s = s.replace('color: #5F5A52">Leđa<select', 'color: #5F5A52">Poleđina<select')
    # drawer slide rules after "Kant fronti"
    m = re.search(r'(<label style="[^"]*">Kant fronti<select.*?</select></label>)', s); s = s[:m.end()] + '\n      ' + SLIDE + s[m.end():]
    # dims: Slepi deo + note
    s = s.replace("['Police', k === 'sink' ? 0 : 1, k === 'sink' || k === 'filler' || k === 'appliance-front']\n    ];",
                  "['Police', k === 'sink' ? 0 : 1, k === 'sink' || k === 'filler' || k === 'appliance-front']\n    ];\n    if (k === 'corner-blind') { D[0][1] = 1100; D.push(['Slepi deo (ugao)', 628, false]); }\n    if (up) D.push(['Slepi deo (gornji ugaoni)', 0, false]);")
    s = s.replace("['Širina', 800, false]", "['Širina', W0, false]")
    s = s.replace('hasDoors: hasDoors,', 'hasDoors: hasDoors, act: act, dec: dec, blind: k === \'corner-blind\',')
    s = s.replace("    var hasDoors = [", JS_ACT + "    var hasDoors = [", 1)
    note = '''      <sc-if value="{{blind}}" hint-placeholder-val="{{ false }}"><p style="margin: 0; font-size: 13px; color: #5F5A52">Slepi deo najmanje: dubina elementa ispred + fronta + maska 50 — donji 628, gornji 388 mm. Provera rasporeda javlja ako krilo udara.</p></sc-if>\n'''
    a = s.index('      <sc-if value="{{hasDoors}}"'); s = s[:a] + note + s[a:]
    s = s.replace("if (st.kind === undefined) { st.kind = 'sink'; st.doors = 2; st.hinge = 'LR';", 'if (st.kind === undefined) { ' + init)
    s = s.replace('class Component extends DCLogic {', 'var UNIT = %r, CONF0 = %s, OWN0 = %s, OWNDEC = %r, W0 = %d;\nclass Component extends DCLogic {' % (unit, 'true' if conf else 'false', 'true' if own else 'false', owndec, 600 if unit == 'G1' else 800), 1)
    for x in ['act:', 'dec:', 'Slepi deo (ugao)', 'Poleđina', 'Klizač fioke', 'e-tabs']: assert x in s, x
    assert 'Leđa' not in s and 'leđa' not in s, [l[:80] for l in s.split('\n') if 'eđa' in l]
    return s

def rail(groups, cur, own):
    h = RL.rail(groups, cur)
    a = h.index('  <span class="r-sep"></span>'); h = h[:a] + '</nav>'
    for u in own:
        h = h.replace('aria-label="%s — konstrukcija potvrđena" data-tip="%s — konstrukcija potvrđena">%s<' % (u, u, u),
                      'aria-label="%s — konstrukcija potvrđena · sopstveni dekor fronte" data-tip="%s — konstrukcija potvrđena · sopstveni dekor fronte">%s<span class="e-own" aria-hidden="true">◆</span><' % (u, u, u))
    return h

# ---- G1 content for ElementMnogo (fixture: 600 × 720 × 320, 1 krilo levo, 1 fah, od poda 1450) ----
G1_SVG = '''<svg viewBox="0 0 640 380" role="img" aria-label="Pogled spreda na korpus sa označenim delovima i bočni presek" style="width: 100%; height: auto; font-family: 'IBM Plex Mono', monospace">
        <rect x="90" y="40" width="10.8" height="216" fill="#EADBC4" stroke="#1C1B19"></rect>
        <rect x="259.2" y="40" width="10.8" height="216" fill="#EADBC4" stroke="#1C1B19"></rect>
        <rect x="100.8" y="245.2" width="158.4" height="10.8" fill="#E0CCAD" stroke="#1C1B19"></rect>
        <rect x="100.8" y="40" width="158.4" height="10.8" fill="#E0CCAD" stroke="#1C1B19"></rect>
        <rect x="100.8" y="142.6" width="158.4" height="10.8" fill="#E0CCAD" stroke="#1C1B19"></rect>
        <text x="70" y="150" text-anchor="end" font-size="11" fill="#1C1B19">1</text>
        <text x="180" y="270" text-anchor="middle" font-size="11" fill="#1C1B19">2 pod</text>
        <text x="180" y="34" text-anchor="middle" font-size="11" fill="#1C1B19">2 plafon</text>
        <text x="180" y="136" text-anchor="middle" font-size="11" fill="#1C1B19">3 fah</text>
        <line x1="90" y1="310" x2="270" y2="310" stroke="#1C1B19"></line><line x1="90" y1="304" x2="90" y2="316" stroke="#1C1B19"></line><line x1="270" y1="304" x2="270" y2="316" stroke="#1C1B19"></line>
        <text x="180" y="330" text-anchor="middle" font-size="12" font-weight="600">600</text>
        <line x1="50" y1="40" x2="50" y2="256" stroke="#1C1B19"></line><line x1="44" y1="40" x2="56" y2="40" stroke="#1C1B19"></line><line x1="44" y1="256" x2="56" y2="256" stroke="#1C1B19"></line>
        <text x="42" y="152" font-size="12" font-weight="600" transform="rotate(-90 42 152)" text-anchor="middle">720</text>
        <rect x="420" y="40" width="96" height="216" fill="#EADBC4" stroke="#1C1B19"></rect>
        <rect x="516" y="40" width="1.5" height="216" fill="#1C1B19"></rect>
        <rect x="414.6" y="40" width="5.4" height="216" fill="#BFC3C7" stroke="#1C1B19"></rect>
        <rect x="414" y="30" width="16" height="8" fill="#5F5A52"></rect>
        <text x="468" y="150" text-anchor="middle" font-size="11" fill="#5F5A52">stranica</text>
        <text x="404" y="150" text-anchor="end" font-size="11" fill="#1C1B19">5</text>
        <text x="526" y="270" font-size="11" fill="#1C1B19">4 poleđina</text>
        <text x="436" y="26" font-size="10" fill="#5F5A52">vešaljka</text>
        <line x1="420" y1="310" x2="516" y2="310" stroke="#1C1B19"></line><line x1="420" y1="304" x2="420" y2="316" stroke="#1C1B19"></line><line x1="516" y1="304" x2="516" y2="316" stroke="#1C1B19"></line>
        <text x="468" y="330" text-anchor="middle" font-size="12" font-weight="600">320</text>
        <text x="90" y="366" font-size="11" fill="#5F5A52">Razmera 1:10 · fronte nisu prikazane u preseku · od poda 1450</text>
      </svg>'''
TD = '<td style="padding: 10px%s">%s</td>'
def row(pos, deo, mat, kom, l, w, kant, cut, note=''):
    mono = "; font-family: 'IBM Plex Mono', monospace"
    return ('          <tr style="border-top: 1px solid #EEEAE2">' + TD % (mono, pos) + TD % ('', deo) + TD % ('', mat) + TD % ('; text-align: right' + mono, kom)
            + TD % ('; text-align: right' + mono, l) + TD % ('; text-align: right' + mono, w) + TD % (mono, kant) + TD % ('; text-align: right' + mono, cut) + TD % ('', note) + '</tr>')
G1_ROWS = '\n'.join([
    row('G1-1', 'Bok', 'Iverica 18 bela W980', 2, 720, 320, '1D 0,8', '720 × 320'),
    row('G1-2', 'Dno / vrh', 'Iverica 18 bela W980', 2, 564, 320, '1D 0,8', '564 × 320'),
    row('G1-3', 'Polica', 'Iverica 18 bela W980', 1, 564, 300, '1D 0,8', '564 × 300'),
    row('G1-4', 'Poleđina', 'HDF 3 bela', 1, 716, 596, '—', '716 × 596'),
    row('G1-5', 'Vrata', 'Iverica 18 antracit U961 ◆', 1, 716, 597, '2D 2K 2', '712 × 593', 'sopstveni dekor')])
OKOV = [('Šarka 110° sa usporivačem', 2), ('Montažna pločica za šarku', 2), ('Vešaljka (par)', 1), ('Nosač police', 4), ('Ručka 128 mm', 1), ('Šraf 3,5 × 16', 16)]
G1_SUM = [('Iverica 18 bela W980', '0,99 m²'), ('Fronte · antracit U961 ◆', '0,43 m²'), ('HDF 3', '0,43 m²'), ('Kant 0,8 / 2', '3,1 / 2,6 m')]

def g1(s):
    s = s.replace('<h1 style="margin: 0; font-size: 26px">D2 · Element za sudoperu</h1>', '<h1 style="margin: 0; font-size: 26px">G1 · Gornji element</h1>')
    s = s.replace('800 × 720 × 560 mm · donji · zid A', '600 × 720 × 320 mm · gornji · zid A')
    a = s.index('<svg viewBox="0 0 640 380" role="img"'); b = s.index('</svg>', a) + 6; s = s[:a] + G1_SVG + s[b:]
    a = s.index('<tbody>', s.index('Krojna lista — D2')); b = s.index('</tbody>', a); s = s[:a + 7] + '\n' + G1_ROWS + '\n        ' + s[b:]
    a = s.index('<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 28px; font-size: 14px">'); a = s.index('>', a) + 1; b = s.index('      </div>\n    </section>', a)
    s = s[:a] + '\n' + '\n'.join('        <div style="display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid #EEEAE2"><span>%s</span><span style="font-family: \'IBM Plex Mono\', monospace">%d kom</span></div>' % x for x in OKOV) + '\n' + s[b:]
    a = s.index('<h2 style="margin: 0; font-size: 16px">Sažetak D2</h2>'); a2 = s.index('<div style="display: grid', a); a2 = s.index('>', a2) + 1; b = s.index('      </div>\n      <a href="KrojnaLista', a2)
    s = s[:a2] + '\n' + '\n'.join('        <div><div style="font-size: 12px; color: #C9C3B8">%s</div><div style="font-family: \'IBM Plex Mono\', monospace; font-size: 20px">%s</div></div>' % x for x in G1_SUM) + '\n' + s[b:]
    s = s.replace('Sažetak D2', 'Sažetak G1').replace('Krojna lista — D2', 'Krojna lista — G1').replace('Okov i repro materijal — D2', 'Okov i repro materijal — G1')
    s = s.replace("st.tplName = 'Sudopera 800 sa izrezom'", "st.tplName = 'Gornji 600'")
    s = s.replace('<title>', '<title>25 elemenata · ', 1).replace('Element D2', 'Element G1')
    return s

if __name__ == '__main__':
    el = page('D2', False, False, 'Iverica 18 antracit U961', "st.kind = 'sink'; st.doors = 2; st.hinge = 'LR';", 'D2', RL.PETROVIC)
    open(R + 'design/Element.dc.html', 'w').write(el)
    many = [(g, [(u, 1 if u == 'G1' else ok) for u, ok in us]) for g, us in RL.MANY]
    mn = g1(page('G1', True, True, 'Iverica 18 antracit U961', "st.kind = 'wall'; st.doors = 1; st.hinge = 'L';", 'G1', many))
    open(R + 'design/ElementMnogo.dc.html', 'w').write(mn)
    print('ok')

# ---- ElementStanja: small crops (D3 greyed konfigurator with its tooltip, D1 Slepi deo, D4 drawer slide rules) ----
def stanja():
    sys.path.insert(0, R + 'design/src/katalog'); import gen as K
    head = K.HEAD.replace('<title>Prostor — 2D editor</title>', '<title>Elementi — stanja</title>').replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    card = 'background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; padding: 20px'
    inp = "font-family: 'IBM Plex Mono', monospace; font-size: 16px; padding: 9px 10px; border: 1px solid #DDD8CE; border-radius: 6px; color: #1C1B19; background: #FFFFFF"
    chip = lambda t, on: '<span style="font-size: 13px; padding: 7px 10px; border-radius: 6px; %s">%s</span>' % ('border: 1px solid #1C1B19; background: #1F2B24; color: #FFFFFF; font-weight: 600' if on else 'border: 1px solid #DDD8CE; background: #FFFFFF', t)
    fld = lambda l, v: '<label style="%s">%s<input type="text" value="%s" style="%s"></label>' % (LBL, l, v, inp)
    tabs = '<div role="tablist" aria-label="Prikaz elementa" class="e-tabs"><button type="button" role="tab" class="e-tab" aria-selected="true">Crtež</button><button type="button" role="tab" class="e-tab" aria-selected="false">3D</button></div>'
    body = '''<div style="font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 900px; padding: 26px 32px; box-sizing: border-box; display: flex; flex-direction: column; gap: 18px">
  <div><h1 style="margin: 0; font-size: 24px">Elementi — posebna stanja</h1><p style="margin: 6px 0 0; font-size: 14px; color: #5F5A52">Isečci iz ekrana Elementi (Element / ElementMnogo). Akcije su u zaglavlju kartice „Konstrukcija“, levo od Crtež / 3D.</p></div>
  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 18px; align-items: start">
    <section aria-label="D3 — front mašine za sudove" style="''' + card + '''; padding-bottom: 84px">
      <div style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #5F5A52; margin-bottom: 10px">D3 · Front mašine za sudove — konfigurator ne može</div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px">
        <h2 style="margin: 0; font-size: 16px">Konstrukcija — pogled spreda i presek</h2>
        <div style="display: flex; align-items: center; gap: 8px">
          <span class="e-ab e-show" role="button" aria-disabled="true" aria-label="Otvori u konfiguratoru" data-tip="Otvori u konfiguratoru — ne može za front mašine za sudove; mere menjaš ovde, u „Mere i vrsta“">''' + I.svg('konfigurator') + '''</span>
          <button type="button" class="e-ab" aria-label="Sačuvaj kao šablon" data-tip="Sačuvaj kao šablon">''' + I.svg('sacuvaj') + '''</button>
          <button type="button" class="e-ab e-done" aria-pressed="true" aria-label="D3 potvrđen" data-tip="D3: konstrukcija je potvrđena — klik poništava">''' + CHECK.replace('{{act.cFill}}', '#FFFFFF').replace('{{act.cTick}}', '#2E6B4E') + '''</button>
          ''' + tabs + '''
        </div>
      </div>
    </section>
    <section aria-label="D4 — pravila fioka" style="''' + card + '''; display: flex; flex-direction: column; gap: 12px">
      <div style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #5F5A52">D4 · Fiokar — Pravila konstrukcije (samo element sa fiokama)</div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px">
        <label style="''' + LBL + '''">Klizač fioke (cela kuhinja)<select style="''' + SELS + '''"><option>GTV · Versalite H45</option></select></label>
        ''' + fld('Rezerva dubine iza klizača (mm)', '60') + '''
        <p style="grid-column: 1 / -1; margin: 0; font-size: 13px; color: #5F5A52">GTV Versalite H45 500 mm · sanduk 554 × 490 spolja, 522 unutra</p>
      </div>
      <p style="margin: 0; font-size: 12.5px; color: #8A8378">Klizač važi za celu kuhinju (pravilo radionice / projekta); menja mere sanduka svih fioka u krojnoj listi.</p>
    </section>
    <section aria-label="D1 — ugaoni element" style="''' + card + '''; grid-column: 1 / -1; display: flex; flex-direction: column; gap: 12px">
      <div style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #5F5A52">D1 · Ugaoni (slepi) — Mere i vrsta</div>
      <div style="display: flex; flex-wrap: wrap; gap: 4px">''' + ''.join(chip(t, t == 'Ugaoni (slepi)') for t in ['Donji', 'Sudopera', 'Fiokar', 'Rerna', 'Ugaoni (slepi)', 'Fronta aparata', 'Filer', 'Gornji', 'Visoki']) + '''</div>
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px">''' + fld('Širina', '1100') + fld('Visina korpusa', '720') + fld('Dubina', '560') + fld('Nogice (od poda)', '100') + fld('Police', '1') + fld('Slepi deo (ugao)', '628') + '''</div>
      <p style="margin: 0; font-size: 13px; color: #5F5A52">Slepi deo najmanje: dubina elementa ispred + fronta + maska 50 — donji 628, gornji 388 mm. Provera rasporeda javlja ako krilo udara.</p>
    </section>
  </div>
</div>'''
    return head + CSS + '</style>\n</helmet>\n' + body + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":640}}\'>\nclass Component extends DCLogic { renderVals() { return {}; } }\n</script>\n</body>\n</html>\n'

if __name__ == '__main__':
    open(R + 'design/ElementStanja.dc.html', 'w').write(stanja()); print('stanja ok')
