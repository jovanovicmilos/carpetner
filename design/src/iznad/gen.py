"""Group "Iznad" (units stacked on wall units) in 3D Izgled za kupca: own front decor row and carcass per group
(Claude Code request 2026-12-03, docs/CLAUDE_DESIGN_REQUESTS.md "3D Izgled — own group Iznad").
python3 design/src/iznad/gen.py → design/Pogled3DIznad.dc.html (from design/Pogled3DKatalog.dc.html) and
design/IznadIzabrano.dc.html (Prostor → selected G5 panel crop).
State drawn: G5 above G3; Kombinacija Donji hrast H1316, Gornji MDF bela P001, Iznad grafit 0074; Korpus Kombinacija:
Iznad grafit, the others bela W10300."""
import os, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'

def P(s, a, b, n=1):
    assert s.count(a) == n, (a[:80], s.count(a)); return s.replace(a, b)

# G5: a 320 mm box on top of the right wall unit (box 2 of the scene), front face + side + top
G5 = ('<polygon points="696.7,-44.8 818.0,25.2 775.5,49.7 654.3,-20.3" fill="{{r.frontIz}}"></polygon>'
      '<polygon points="696.7,-44.8 818.0,25.2 775.5,49.7 654.3,-20.3" fill="#FFFFFF" fill-opacity="0.18"></polygon>'
      '<polygon points="818.0,70.2 775.5,94.7 775.5,49.7 818.0,25.2" fill="{{r.frontIz}}"></polygon>'
      '<polygon points="818.0,70.2 775.5,94.7 775.5,49.7 818.0,25.2" fill="#000000" fill-opacity="0.22"></polygon>'
      '<polygon points="654.3,24.7 775.5,94.7 775.5,49.7 654.3,-20.3" fill="{{r.frontIz}}"></polygon>'
      '<polyline points="654.3,24.7 775.5,94.7 775.5,49.7 654.3,-20.3 654.3,24.7" fill="none" stroke="#1C1B19" stroke-opacity="0.35" stroke-width="0.8"></polyline>'
      '<line x1="714.9" y1="59.7" x2="714.9" y2="14.7" stroke="#1C1B19" stroke-opacity="0.35" stroke-width="0.8"></line>'
      '<text x="715" y="44" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" fill="#FFFFFF" fill-opacity="0.85" transform="rotate(30 715 44)">G5</text>')

KORPUS_OLD_HEAD = '<div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px"><span style="font-size: 13px; font-weight: 600">Korpus</span><span style="font-size: 12px; color: #5F5A52; text-align: right">{{ko.cur}} · svi elementi</span></div>'
KORPUS_HEAD = ('<div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px"><span style="font-size: 13px; font-weight: 600">Korpus</span><span style="font-size: 12px; color: #5F5A52; text-align: right">{{ko.head}}</span></div>\n'
  '        <div role="radiogroup" aria-label="Dekor korpusa" style="display: flex; gap: 2px; padding: 3px; background: #EEEAE2; border-radius: 8px"><button type="button" role="radio" aria-checked="{{ko.oneSel}}" onClick="{{ko.setOne}}" style="{{ko.oneStyle}}">Jedan dekor</button><button type="button" role="radio" aria-checked="{{ko.comboSel}}" onClick="{{ko.setCombo}}" style="{{ko.comboStyle}}">Po grupama</button></div>\n'
  '        <sc-if value="{{ko.one}}" hint-placeholder-val="{{ false }}">')
KORPUS_COMBO = ('</sc-if>\n'
  '        <sc-if value="{{ko.combo}}" hint-placeholder-val="{{ true }}">\n'
  '          <div style="display: flex; flex-direction: column; border: 1px solid #E6E1D8; border-radius: 8px; overflow: hidden">\n'
  '            <sc-for list="{{ko.rows}}" as="k" hint-placeholder-count="4"><div style="{{k.wrap}}">\n'
  '              <button type="button" aria-expanded="{{k.exp}}" onClick="{{k.toggle}}" style="display: flex; align-items: center; gap: 8px; width: 100%; min-height: 36px; padding: 6px 10px; border: 0; background: transparent; font: inherit; font-size: 12.5px; color: #1C1B19; cursor: pointer; text-align: left"><span style="{{k.sw}}"></span><span style="font-weight: 600; width: 52px">{{k.label}}</span><span style="flex: 1; color: #5F5A52; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{{k.cur}}</span><span aria-hidden="true" style="{{k.chev}}">›</span></button>\n'
  '              <sc-if value="{{k.isOpen}}" hint-placeholder-val="{{ false }}"><div style="display: flex; flex-wrap: wrap; gap: 5px; padding: 2px 10px 10px 40px"><sc-for list="{{k.opts}}" as="mo" hint-placeholder-count="6"><button type="button" class="c-sw" aria-pressed="{{mo.sel}}" aria-label="Korpus {{k.label}}: {{mo.name}}" data-tip="{{mo.tip}}" onClick="{{mo.pick}}" style="{{mo.style}}; width: 30px; height: 30px"></button></sc-for><button type="button" class="c-sw" aria-label="Sve ploče iz kataloga" data-tip="Sve ploče iz kataloga" style="width: 30px; height: 30px; border-radius: 8px; border: 1.5px dashed #BDB5A6; background: #FFFFFF; color: #5F5A52; cursor: pointer; font-size: 15px">+</button></div></sc-if>\n'
  '            </div></sc-for>\n'
  '          </div>\n'
  '        </sc-if>\n'
  '        <span style="font-size: 12px; color: #5F5A52">2 elementa imaju svoj korpus (Element → Korpus)</span>')
KORPUS_NOTE = '\n        <span style="font-size: 12px; color: #5F5A52">2 elementa imaju svoj korpus (Element → Korpus)</span>'

KO_JS = r'''      ko: (function () {
        var kc = st.kmode === 'combo', GR = [['low', 'Donji'], ['up', 'Gornji'], ['tall', 'Visoki'], ['iz', 'Iznad']];
        var ki = function (g) { return kc ? st['k' + g] : st.korpus; };
        var usedK = []; GR.forEach(function (g) { if (usedK.indexOf(ki(g[0])) < 0) usedK.push(ki(g[0])); });
        return { one: !kc, combo: kc, oneSel: kc ? 'false' : 'true', comboSel: kc ? 'true' : 'false', oneStyle: seg(!kc) + '; flex: 1', comboStyle: seg(kc) + '; flex: 1',
          setOne: function () { self.setState({ kmode: 'one' }); }, setCombo: function () { self.setState({ kmode: 'combo' }); },
          head: kc ? usedK.length + (usedK.length === 1 ? ' dekor' : ' dekora') + ' korpusa' : FRONTS[st.korpus][2] + ' · svi elementi',
          cur: FRONTS[st.korpus][2],
          opts: FRONTS.map(function (m, i) { return { name: m[0], tip: tipOf(m[0]), cls: 'c-sw', sel: st.korpus === i ? 'true' : 'false', style: swatch(m[1], st.korpus === i), pick: function () { self.setState({ korpus: i }); } }; }),
          rows: GR.map(function (g, n) { var v = ki(g[0]), open = st.kOpen === g[0];
            return { label: g[1], cur: FRONTS[v][0] + (g[0] === 'iz' ? ' · G5' : ''), isOpen: open, exp: open ? 'true' : 'false',
              wrap: (n ? 'border-top: 1px solid #EEEAE2; ' : '') + (open ? 'background: #FAF8F4' : ''),
              sw: swatch(FRONTS[v][1], false) + '; width: 22px; height: 22px; border-radius: 5px; flex: none; pointer-events: none',
              chev: 'color: #8A8378; font-size: 16px; display: inline-block; transform: rotate(' + (open ? 90 : 0) + 'deg)',
              toggle: function () { self.setState({ kOpen: open ? null : g[0] }); },
              opts: FRONTS.map(function (m, i) { return { name: m[0], tip: tipOf(m[0]), sel: v === i ? 'true' : 'false', style: swatch(m[1], v === i), pick: function () { var p = {}; p['k' + g[0]] = i; self.setState(p); } }; }) }; }) };
      })(),
'''

def build():
    s = open(R + 'design/Pogled3DKatalog.dc.html').read()
    s = P(s, '<title>Ploče iz kataloga radionice · ', '<title>Grupa Iznad (G5 iznad G3) · ')
    # scene: G5 after the front face of the right wall unit
    s = P(s, '<polygon points="654.3,125.5 775.5,195.5 775.5,94.7 654.3,24.7" fill="{{r.frontUp}}"></polygon>', '<polygon points="654.3,125.5 775.5,195.5 775.5,94.7 654.3,24.7" fill="{{r.frontUp}}"></polygon>' + G5)
    # state: combo fronts Donji hrast (4), Gornji MDF bela (3), Iznad grafit (1); korpus per group
    s = P(s, "front: 5, korpus: 0, fmode: (INIT_F && INIT_F.fmode) || 'one', fLow: (INIT_F && INIT_F.fLow != null) ? INIT_F.fLow : 4, fUp: (INIT_F && INIT_F.fUp != null) ? INIT_F.fUp : 0,",
          "front: 5, korpus: 0, kmode: 'combo', klow: 0, kup: 0, ktall: 0, kiz: 1, kOpen: 'iz', fIz: 1, fmode: 'combo', fLow: 4, fUp: 3,")
    s = P(s, "fTall: (INIT_F && INIT_F.fTall != null) ? INIT_F.fTall : 4,", "fTall: 4,")
    # fronts: fourth group
    s = P(s, "gi = { low: combo ? st.fLow : st.front, up: combo ? st.fUp : st.front, tall: combo ? st.fTall : st.front };",
          "gi = { low: combo ? st.fLow : st.front, up: combo ? st.fUp : st.front, tall: combo ? st.fTall : st.front, iz: combo ? (st.fIz == null ? st.fUp : st.fIz) : st.front };")
    s = P(s, "['low', 'tall', 'up'].forEach(", "['low', 'tall', 'up', 'iz'].forEach(")
    s = P(s, "var row = function (g, label) { return { label: label, cur: FRONTS[gi[g]][0],",
          "var row = function (g, label) { return { label: label, cur: FRONTS[gi[g]][0] + (g === 'iz' && st.fIz == null ? ' · prati Gornji' : ''),")
    s = P(s, "rows: [row('low', 'Donji'), row('up', 'Gornji'), row('tall', 'Visoki')],", "rows: [row('low', 'Donji'), row('up', 'Gornji'), row('tall', 'Visoki'), row('iz', 'Iznad · G5')],")
    s = P(s, "frontTall: st.fmode === 'combo' ? FRONTS[st.fTall][1] : F[1],",
          "frontTall: st.fmode === 'combo' ? FRONTS[st.fTall][1] : F[1], frontIz: st.fmode === 'combo' ? FRONTS[st.fIz == null ? st.fUp : st.fIz][1] : F[1],")
    # korpus
    a = s.index('      ko: { cur: FRONTS[st.korpus][2]'); b = s.index('\n', a) + 1; s = s[:a] + KO_JS + s[b:]
    s = P(s, KORPUS_OLD_HEAD, KORPUS_HEAD)
    s = P(s, KORPUS_NOTE, '\n        ' + KORPUS_COMBO)
    s = P(s, '<span style="font-size: 12px; color: #5F5A52; line-height: 1.4">Pojedinačni element može imati svoj dekor',
          '<span style="font-size: 12px; color: #5F5A52; line-height: 1.4">Red „Iznad“ se vidi samo kad u projektu postoji element iznad gornjeg; dok se ne izabere drugačije, prati Gornji. Pojedinačni element može imati svoj dekor')
    s = s.replace("cls: 'c-sw' + (i === 0 ? ' c-show' : '')", "cls: 'c-sw'")
    return s

PANEL = '''<div style="font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 360px; padding: 20px; box-sizing: border-box">
  <aside aria-label="Izabrano — G5" style="width: 360px; background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; box-sizing: border-box">
    <span style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #5F5A52">Prostor → Izabrano</span>
    <strong style="font-size: 17px">G5 · Gornji iznad</strong>
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px">
      <label style="display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #5F5A52">Širina (cm)<input type="text" value="60" style="font: 15px 'IBM Plex Mono', monospace; padding: 8px 10px; border: 1px solid #DDD8CE; border-radius: 6px; color: #1C1B19; box-sizing: border-box; width: 100%; min-width: 0"></label>
      <label style="display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #5F5A52">Visina (cm)<input type="text" value="32" style="font: 15px 'IBM Plex Mono', monospace; padding: 8px 10px; border: 1px solid #DDD8CE; border-radius: 6px; color: #1C1B19; box-sizing: border-box; width: 100%; min-width: 0"></label>
    </div>
    <div style="display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #5F5A52">
      <span style="display: flex; align-items: center; gap: 6px">Dekor fronte<span style="font-size: 11.5px; padding: 1px 7px; border-radius: 999px; background: #E2EFE6; color: #1D4632">grupa Iznad</span></span>
      <button type="button" class="ui-select ui-trigger" role="combobox" aria-label="Dekor fronte" aria-expanded="false" style="width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left">Kao grupa · Iznad — grafit 0074 Terra</button>
      <span style="font-size: 12px; line-height: 1.4">Prati dekor grupe Iznad (elementi iznad gornjih). Promena grupe (3D → Izgled za kupca → Fronte) menja i ovaj element.</span>
    </div>
    <p style="margin: 0; font-size: 12.5px; color: #5F5A52; line-height: 1.45">Stoji na G3 (od njegovog vrha do plafona) · Dubina 32 · Zid A · 120–180 od početka zida</p>
  </aside>
</div>'''

def panel():
    sys.path.insert(0, R + 'design/src/katalog'); import gen as K
    head = K.HEAD.replace('<title>Prostor — 2D editor</title>', '<title>Prostor — izabran element iznad (G5)</title>').replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    return head + '</style>\n</helmet>\n' + PANEL + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":400,"height":360}}\'>\nclass Component extends DCLogic { renderVals() { return {}; } }\n</script>\n</body>\n</html>\n'

if __name__ == '__main__':
    open(R + 'design/Pogled3DIznad.dc.html', 'w').write(build())
    open(R + 'design/IznadIzabrano.dc.html', 'w').write(panel())
    print('ok')
