"""Fronts in two or more decors (user 2026-12-02): patches design/Pogled3D.dc.html (Izgled za kupca → Fronte:
Jedan dekor | Kombinacija) and writes design/Pogled3DDvaDekora.dc.html (two decors preset)."""
import os, re
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
p = R + 'design/Pogled3D.dc.html'; s = open(p).read()
assert 'fmode' not in s, 'already patched'
# scene: fronts by group (0-2 low, 3-5 tall, 6-11 upper)
idx = [0]
def rep(m):
    k = idx[0]; idx[0] += 1
    return '{{r.frontLow}}' if k < 3 else '{{r.frontTall}}' if k < 6 else '{{r.frontUp}}'
s = re.sub(r'\{\{r\.front\}\}', rep, s); assert idx[0] == 12
s = s.replace("front: 0, wt: 0,", "front: 0, fmode: (INIT_F && INIT_F.fmode) || 'one', fLow: (INIT_F && INIT_F.fLow != null) ? INIT_F.fLow : 4, fUp: (INIT_F && INIT_F.fUp != null) ? INIT_F.fUp : 0, fTall: (INIT_F && INIT_F.fTall != null) ? INIT_F.fTall : 4, wt: 0,", 1)
s = s.replace("var FRONTS = [", "var INIT_F = null;\nvar FRONTS = [", 1)
a = "      r: { front: F[1], wt: WT[1],"
assert a in s
s = s.replace(a, """      fr: (function () {
        var combo = st.fmode === 'combo', gi = { low: combo ? st.fLow : st.front, up: combo ? st.fUp : st.front, tall: combo ? st.fTall : st.front };
        var used = []; ['low', 'tall', 'up'].forEach(function (g) { if (used.indexOf(gi[g]) < 0) used.push(gi[g]); });
        var row = function (g, label) { return { label: label, cur: FRONTS[gi[g]][0], opts: FRONTS.map(function (m, i) { return { name: m[0], sel: gi[g] === i ? 'true' : 'false', style: swatch(m[1], gi[g] === i), pick: function () { var p = {}; p['f' + g.charAt(0).toUpperCase() + g.slice(1)] = i; self.setState(p); } }; }) }; };
        var PRE = [['Dvobojno: donji i visoki · gornji', 4, 0, 4], ['Tamno dole, svetlo gore', 3, 0, 3], ['Drvo dole, kašmir gore', 5, 1, 5], ['Tri dekora', 4, 0, 1]];
        return { oneStyle: seg(!combo) + '; flex: 1', comboStyle: seg(combo) + '; flex: 1', one: !combo, combo: combo, oneSel: combo ? 'false' : 'true', comboSel: combo ? 'true' : 'false',
          setOne: function () { self.setState({ fmode: 'one' }); }, setCombo: function () { self.setState({ fmode: 'combo' }); },
          rows: [row('low', 'Donji'), row('up', 'Gornji'), row('tall', 'Visoki')],
          count: used.length + (used.length === 1 ? ' dekor' : ' dekora') + ' fronti',
          presets: PRE.map(function (q) { var on = combo && st.fLow === q[1] && st.fUp === q[2] && st.fTall === q[3]; return { t: q[0], sel: on ? 'true' : 'false', style: chip(on), pick: function () { self.setState({ fmode: 'combo', fLow: q[1], fUp: q[2], fTall: q[3] }); } }; }),
          oneOpts: FRONTS.map(function (m, i) { return { name: m[0], sel: st.front === i ? 'true' : 'false', style: swatch(m[1], st.front === i), pick: function () { self.setState({ front: i }); } }; }),
          oneCur: F[2],
          plinth: FRONTS[gi.low][1].indexOf('url') === 0 ? '#2E2D2B' : FRONTS[gi.low][1] };
      })(),
      r: { front: F[1], wt: WT[1],""")
s = s.replace("plinth: F[1].indexOf('url') === 0 ? '#2E2D2B' : F[1],", "plinth: F[1].indexOf('url') === 0 ? '#2E2D2B' : F[1], frontLow: st.fmode === 'combo' ? FRONTS[st.fLow][1] : F[1], frontUp: st.fmode === 'combo' ? FRONTS[st.fUp][1] : F[1], frontTall: st.fmode === 'combo' ? FRONTS[st.fTall][1] : F[1],", 1)
s = s.replace("{{r.plinth}}", "{{fr.plinth}}")
s = s.replace("matGroups: [group('Fronte', FRONTS, 'front', F[2]), ", "matGroups: [")
blk = '''      <div style="display: flex; flex-direction: column; gap: 8px">
        <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px"><span style="font-size: 13px; font-weight: 600">Fronte</span><span style="font-size: 12px; color: #5F5A52; text-align: right">{{fr.count}}</span></div>
        <div role="radiogroup" aria-label="Dekor fronti" style="display: flex; gap: 2px; padding: 3px; background: #EEEAE2; border-radius: 8px"><button type="button" role="radio" aria-checked="{{fr.oneSel}}" onClick="{{fr.setOne}}" style="{{fr.oneStyle}}">Jedan dekor</button><button type="button" role="radio" aria-checked="{{fr.comboSel}}" onClick="{{fr.setCombo}}" style="{{fr.comboStyle}}">Kombinacija</button></div>
        <sc-if value="{{fr.one}}" hint-placeholder-val="{{ true }}">
          <div style="display: flex; flex-wrap: wrap; gap: 6px"><sc-for list="{{fr.oneOpts}}" as="mo" hint-placeholder-count="6"><button type="button" aria-pressed="{{mo.sel}}" aria-label="{{mo.name}}" title="{{mo.name}}" onClick="{{mo.pick}}" style="{{mo.style}}"></button></sc-for><button type="button" aria-label="Više dekora" title="Više dekora" style="width: 38px; height: 38px; border-radius: 8px; border: 1.5px dashed #BDB5A6; background: #FFFFFF; color: #5F5A52; cursor: pointer; font-size: 18px">+</button></div>
          <span style="font-size: 12px; color: #5F5A52">{{fr.oneCur}} — sve fronte</span>
        </sc-if>
        <sc-if value="{{fr.combo}}" hint-placeholder-val="{{ false }}">
          <div style="display: flex; flex-wrap: wrap; gap: 4px"><sc-for list="{{fr.presets}}" as="q" hint-placeholder-count="4"><button type="button" aria-pressed="{{q.sel}}" onClick="{{q.pick}}" style="{{q.style}}">{{q.t}}</button></sc-for></div>
          <sc-for list="{{fr.rows}}" as="g" hint-placeholder-count="3">
            <div style="display: flex; flex-direction: column; gap: 5px; padding-top: 4px">
              <div style="display: flex; justify-content: space-between; gap: 8px; font-size: 12.5px"><span style="font-weight: 600">{{g.label}}</span><span style="color: #5F5A52">{{g.cur}}</span></div>
              <div style="display: flex; flex-wrap: wrap; gap: 5px"><sc-for list="{{g.opts}}" as="mo" hint-placeholder-count="6"><button type="button" aria-pressed="{{mo.sel}}" aria-label="{{g.label}}: {{mo.name}}" title="{{mo.name}}" onClick="{{mo.pick}}" style="{{mo.style}}; width: 32px; height: 32px"></button></sc-for><button type="button" aria-label="Više dekora" title="Više dekora" style="width: 32px; height: 32px; border-radius: 8px; border: 1.5px dashed #BDB5A6; background: #FFFFFF; color: #5F5A52; cursor: pointer; font-size: 16px">+</button></div>
            </div>
          </sc-for>
          <span style="font-size: 12px; color: #5F5A52; line-height: 1.4">Pojedinačni element može imati svoj dekor (Prostor → Izabrano → Dekor fronte). Svaki dekor ide u krojnu listu i ponudu posebno.</span>
        </sc-if>
      </div>
'''
a = '      <sc-for list="{{matGroups}}" as="mg" hint-placeholder-count="5">\n'
assert s.count(a) == 1; s = s.replace(a, blk + a)
open(p, 'w').write(s)
v = s.replace("var INIT_F = null;", "var INIT_F = { fmode: 'combo', fLow: 4, fUp: 0, fTall: 4 };").replace('<title>', '<title>Dva dekora fronti · ', 1)
open(R + 'design/Pogled3DDvaDekora.dc.html', 'w').write(v)
print('ok')
