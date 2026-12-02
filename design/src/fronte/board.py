"""Board FronteDekori: what changes with fronts in 1 / 2 / 3 decors — Izabrano (Dekor fronte), Krojna lista, Ponuda.
Areas, edge lengths and pieces are the Petrović fronts (design/KrojnaLista fronte rows) split by group:
donji 2,48 m² / 23 m kanta 2, gornji 1,42 m² / 11 m, visoki 1,23 m² / 7 m (sum = 5,14 m², 41 m as today)."""
import os, sys, json
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
sys.path.insert(0, R + 'design/src/katalog'); import gen as K

ROWS = {
  'donji': [['Vrata', 'D1 D6', 2, 716, 597], ['Vrata', 'D2', 2, 716, 397], ['Fronta MSP', 'D3', 1, 716, 597], ['Fronta fioke', 'D4', 1, 597, 176], ['Fronta fioke', 'D4', 2, 597, 266], ['Filer', 'F', 1, 716, 196], ['Fronta fioke', 'D5', 1, 597, 116]],
  'gornji': [['Vrata', 'G1 G3', 2, 716, 597], ['Vrata', 'G2 G4', 2, 716, 397]],
  'visoki': [['Vrata frižider', 'V1', 1, 1696, 597], ['Vrata gornja', 'V1', 1, 597, 366]]}
AREA = {'donji': 2.48, 'gornji': 1.42, 'visoki': 1.23}
EDGE = {'donji': 23, 'gornji': 11, 'visoki': 7}
DEC = {'U708': ['Iverica 18 siva U708', '#D1CDCA', 8900, 70], 'H1145': ['Iverica 18 hrast Bardolino H1145', '#B98E5F', 8400, 79], 'U961': ['Iverica 18 antracit U961', '#3A3C3F', 9100, 72]}
SETS = {1: {'donji': 'U708', 'gornji': 'U708', 'visoki': 'U708'}, 2: {'donji': 'H1145', 'gornji': 'U708', 'visoki': 'H1145'}, 3: {'donji': 'H1145', 'gornji': 'U708', 'visoki': 'U961'}}

JS = r'''
class Component extends DCLogic {
  constructor(p) { super(p); this.state = { n: 2, own: false, pop: null, selRect: null }; }
  renderVals() {
    var self = this, s = this.state, set = SETS[s.n];
    var nf = function (v, d) { return v.toFixed(d || 0).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
    var groups = {};
    ['donji', 'visoki', 'gornji'].forEach(function (g) { var d = set[g]; groups[d] = groups[d] || { d: d, gs: [], area: 0, edge: 0, rows: [] }; groups[d].gs.push(g); groups[d].area += AREA[g]; groups[d].edge += EDGE[g]; groups[d].rows = groups[d].rows.concat(ROWS[g]); });
    var list = Object.keys(groups).map(function (k) { var x = groups[k]; x.sheets = Math.ceil(x.area / 4.35); return x; });
    var GN = { donji: 'donji', gornji: 'gornji', visoki: 'visoki' };
    var cards = list.map(function (x) { var D = DEC[x.d]; return { t: D[0] + ' · fronte', who: x.gs.map(function (g) { return GN[g]; }).join(' + '), big: x.sheets + (x.sheets === 1 ? ' ploča' : ' ploče'), sub: '2800 × 2070 · ' + nf(x.area, 2) + ' m² delova · kant 2: ' + x.edge + ' m', sw: 'width: 14px; height: 14px; border-radius: 3px; border: 1px solid #BDB6AA; flex: none; background: ' + D[1] }; });
    var tables = list.map(function (x) { var D = DEC[x.d]; return { t: 'Fronte — ' + D[0].replace('Iverica 18 ', ''), who: x.gs.map(function (g) { return GN[g]; }).join(' + '), sw: 'width: 12px; height: 12px; border-radius: 3px; border: 1px solid #BDB6AA; background: ' + D[1], rows: x.rows.map(function (r) { return { a: r[0], b: r[1], c: String(r[2]), d: String(r[3]), e: String(r[4]), k: '2D 2K · 2 ' + x.d }; }) }; });
    var lines = [], tot = 0;
    list.forEach(function (x) { var D = DEC[x.d]; var a = x.sheets * D[2], b = x.edge * D[3]; tot += a + b;
      lines.push({ t: D[0] + ' — fronte (ploča)', q: String(x.sheets), p: nf(D[2]), s: nf(a) });
      lines.push({ t: 'Kant ABS 2 × 22 ' + x.d + ' — fronte', q: x.edge + ' m', p: nf(D[3]), s: nf(b) }); });
    var opts = [['grupa', 'Kao grupa · Donji — ' + DEC[set.donji][0].replace('Iverica 18 ', '')]].concat(Object.keys(DEC).map(function (k) { return [k, DEC[k][0].replace('Iverica 18 ', '')]; }));
    var cur = s.own ? 'U961' : 'grupa', isOpen = s.pop === 'dek', r = s.selRect || { left: 0, top: 0, bottom: 0, width: 200 };
    return {
      ns: [1, 2, 3].map(function (n) { return { t: n + (n === 1 ? ' dekor' : ' dekora'), sel: s.n === n ? 'true' : 'false', pick: function () { self.setState({ n: n }); } }; }),
      cards: cards, tables: tables, lines: lines, total: nf(tot), nDec: list.length + (list.length === 1 ? ' dekor fronti' : ' dekora fronti'),
      dek: { open: isOpen ? 'true' : 'false', isOpen: isOpen, label: opts.filter(function (o) { return o[0] === cur; })[0][1], wrap: 'position: relative',
        box: 'left: ' + r.left + 'px; width: ' + r.width + 'px; top: ' + (r.bottom + 4) + 'px',
        toggle: function (e) { if (e && e.stopPropagation) e.stopPropagation(); var b = e.currentTarget.getBoundingClientRect(); self.setState({ pop: isOpen ? null : 'dek', selRect: { left: b.left, top: b.top, bottom: b.bottom, width: b.width } }); },
        key: function (e) { if (e.key === 'Escape') self.setState({ pop: null }); },
        opts: opts.map(function (o) { return { t: o[1], sel: o[0] === cur ? 'true' : 'false', on: o[0] === cur, pick: function (e) { if (e && e.stopPropagation) e.stopPropagation(); self.setState({ pop: null, own: o[0] !== 'grupa' }); } }; }) },
      own: s.own, notOwn: !s.own, ownNote: s.own ? 'Sopstveni dekor: D2 je izuzetak — na planu i u nacrtima ima oznaku ◆, u krojnoj listi ide u grupu „Fronte — antracit U961“.' : 'Prati dekor grupe Donji. Promena grupe (3D → Izgled za kupca → Fronte) menja i ovaj element.',
      closePop: function () { if (s.pop) self.setState({ pop: null }); }
    };
  }
}
'''

BODY = '''<div style="font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 1100px; padding: 26px 32px; box-sizing: border-box; display: flex; flex-direction: column; gap: 18px" onClick="{{closePop}}">
  <div style="display: flex; align-items: flex-end; gap: 16px">
    <div style="flex: 1"><h1 style="margin: 0; font-size: 26px">Fronte u više dekora</h1><p style="margin: 6px 0 0; font-size: 14px; color: #5F5A52">Kuhinja Petrović. Izbor u 3D → Izgled za kupca → Fronte (Jedan dekor | Kombinacija). Ovde: šta se menja u Izabrano, krojnoj listi i ponudi.</p></div>
    <div role="radiogroup" aria-label="Broj dekora" class="ui-tabs" style="width: 360px"><sc-for list="{{ns}}" as="o" hint-placeholder-count="3"><button type="button" role="radio" class="ui-tab" aria-checked="{{o.sel}}" onClick="{{o.pick}}">{{o.t}}</button></sc-for></div>
  </div>
  <div style="display: grid; grid-template-columns: 340px minmax(0, 1fr); gap: 18px; align-items: start">
    <section aria-label="Izabrano — D2" style="background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px">
      <span style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #5F5A52">Prostor → Izabrano</span>
      <strong style="font-size: 17px">D2 · Element za sudoperu</strong>
      <div class="ui-label"><span>Dekor fronte</span>''' + K.sel('dek', 'Dekor fronte') + '''</div>
      <sc-if value="{{own}}" hint-placeholder-val="{{ false }}"><span style="align-self: flex-start; font-size: 12px; font-weight: 600; padding: 2px 9px; border-radius: 999px; background: #FFF4D6; color: #7A5300">◆ sopstveni dekor</span></sc-if>
      <p style="margin: 0; font-size: 13px; color: #5F5A52; line-height: 1.45">{{ownNote}}</p>
      <p style="margin: 0; font-size: 12.5px; color: #8A8378">Isto polje je i u Konfiguratoru (Prilagođeni element → Materijali).</p>
    </section>
    <div style="display: flex; flex-direction: column; gap: 14px; min-width: 0">
      <section aria-label="Krojna lista — sažetak" style="display: flex; flex-direction: column; gap: 10px">
        <h2 style="margin: 0; font-size: 16px">Krojna lista → sažetak <span style="font-weight: 400; color: #5F5A52; font-size: 13.5px">· {{nDec}}</span></h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px">
          <sc-for list="{{cards}}" as="c" hint-placeholder-count="2"><div class="ui-card" style="padding: 14px 16px; border-color: #B9D8BF"><div style="font-size: 13px; color: #5F5A52; display: flex; align-items: center; gap: 6px"><span style="{{c.sw}}"></span>{{c.t}}</div><div style="font: 600 24px 'IBM Plex Mono', monospace; margin-top: 4px">{{c.big}}</div><div style="font-size: 13px; color: #5F5A52">{{c.sub}}</div><div style="font-size: 12px; color: #2E6B4E; margin-top: 2px">{{c.who}}</div></div></sc-for>
        </div>
      </section>
      <sc-for list="{{tables}}" as="tb" hint-placeholder-count="2">
      <section style="background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; overflow: hidden">
        <div style="display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #FAF8F4; border-bottom: 1px solid #DDD8CE"><span style="{{tb.sw}}"></span><strong style="font-size: 14px">{{tb.t}}</strong><span style="font-size: 12.5px; color: #5F5A52">· {{tb.who}}</span></div>
        <table style="width: 100%; border-collapse: collapse; font-size: 13px"><thead><tr style="color: #5F5A52; text-align: left"><th style="padding: 6px 14px; font-weight: 500">Deo</th><th style="padding: 6px; font-weight: 500">Elementi</th><th style="padding: 6px; font-weight: 500; text-align: right">Kom</th><th style="padding: 6px; font-weight: 500; text-align: right">Dužina</th><th style="padding: 6px; font-weight: 500; text-align: right">Širina</th><th style="padding: 6px 14px; font-weight: 500">Kant</th></tr></thead>
        <tbody style="font-family: 'IBM Plex Mono', monospace"><sc-for list="{{tb.rows}}" as="r" hint-placeholder-count="4"><tr style="border-top: 1px solid #EFEBE4"><td style="padding: 6px 14px; font-family: 'IBM Plex Sans', sans-serif">{{r.a}}</td><td style="padding: 6px">{{r.b}}</td><td style="padding: 6px; text-align: right">{{r.c}}</td><td style="padding: 6px; text-align: right">{{r.d}}</td><td style="padding: 6px; text-align: right">{{r.e}}</td><td style="padding: 6px 14px">{{r.k}}</td></tr></sc-for></tbody></table>
      </section>
      </sc-for>
      <section aria-label="Ponuda — fronte" style="background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; padding: 14px 16px">
        <h2 style="margin: 0 0 8px; font-size: 16px">Ponuda → materijal (samo fronte)</h2>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px"><thead><tr style="text-align: left; color: #5F5A52; font-size: 13px"><th style="padding: 6px 0; font-weight: 500">Stavka</th><th style="padding: 6px 8px; font-weight: 500; text-align: right">Količina</th><th style="padding: 6px 8px; font-weight: 500; text-align: right">Cena</th><th style="padding: 6px 0; font-weight: 500; text-align: right">Iznos</th></tr></thead>
        <tbody style="font-family: 'IBM Plex Mono', monospace"><sc-for list="{{lines}}" as="l" hint-placeholder-count="4"><tr style="border-top: 1px solid #EEEAE2"><td style="padding: 8px 0; font-family: 'IBM Plex Sans', sans-serif">{{l.t}}</td><td style="padding: 8px; text-align: right">{{l.q}}</td><td style="padding: 8px; text-align: right">{{l.p}}</td><td style="padding: 8px 0; text-align: right">{{l.s}}</td></tr></sc-for>
        <tr style="border-top: 2px solid #1C1B19"><td style="padding: 8px 0; font-family: 'IBM Plex Sans', sans-serif; font-weight: 600">Ukupno fronte</td><td></td><td></td><td style="padding: 8px 0; text-align: right; font-weight: 600">{{total}}</td></tr></tbody></table>
        <p style="margin: 8px 0 0; font-size: 12.5px; color: #5F5A52">Svaki dekor je svoja stavka sa svojom cenom (uloga fronta u Katalogu i cenama); dekor bez cene ide u upozorenje „Nema cene u cenovniku“. Isto u poređenju pilana i nalogu pilani.</p>
      </section>
    </div>
  </div>
</div>'''

def page():
    head = K.HEAD.replace('<title>Prostor — 2D editor</title>', '<title>Fronte u više dekora</title>').replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    data = 'var ROWS = %s;\nvar AREA = %s;\nvar EDGE = %s;\nvar DEC = %s;\nvar SETS = %s;\n' % tuple(json.dumps(x, ensure_ascii=False) for x in (ROWS, AREA, EDGE, DEC, SETS))
    return head + '</style>\n</helmet>\n' + BODY + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":1100}}\'>\n' + data + JS + '</script>\n</body>\n</html>\n'

if __name__ == '__main__':
    open(R + 'design/FronteDekori.dc.html', 'w').write(page()); print('ok')
