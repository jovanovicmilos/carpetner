import json, sys, re
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
RR = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
from data import build
M = open(RR + 'design/Main.dc.html').read().split('\n')
HEAD = '\n'.join(M[:123])  # up to before </style>
HDR = '\n'.join(M[127:160])
UNITJS = '''  unitVals() {
    var self = this, cm = false;
    try { cm = window.localStorage.getItem('kroj.unit') === 'cm'; } catch (x) {}
    var setU = function (u) { try { window.localStorage.setItem('kroj.unit', u); } catch (x) {} self.setState({}); };
    var uOn = 'font: 500 13px/1 \\'IBM Plex Sans\\', sans-serif; height: 100%; padding: 0 12px; border: 0; border-radius: 6px; background: #8CC5A2; color: #1C1B19; box-shadow: 0 1px 2px rgba(0,0,0,0.2); cursor: pointer';
    var uOff = 'font: 500 13px/1 \\'IBM Plex Sans\\', sans-serif; height: 100%; padding: 0 12px; border: 0; border-radius: 6px; background: transparent; color: #D8D3C9; cursor: pointer';
    var on = true; try { on = window.localStorage.getItem('kroj.help') !== 'off'; } catch (x) {}
    var base = 'font: 500 14px/1 \\'IBM Plex Sans\\', sans-serif; display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px; border-radius: 6px; cursor: pointer; box-sizing: border-box; ';
    return { mmStyle: cm ? uOff : uOn, cmStyle: cm ? uOn : uOff, mmPressed: cm ? 'false' : 'true', cmPressed: cm ? 'true' : 'false', setMm: function () { setU('mm'); }, setCm: function () { setU('cm'); },
      helpClass: on ? 'k-helpon' : 'k-helpoff', helpPressed: on ? 'true' : 'false',
      helpStyle: base + (on ? 'border: 1px solid #8CC5A2; background: #8CC5A2; color: #1C1B19; box-shadow: 0 1px 2px rgba(0,0,0,0.2)' : 'border: 1px solid #3E5045; background: #26352C; color: #F3F1EC'),
      toggleHelp: function () { try { window.localStorage.setItem('kroj.help', on ? 'off' : 'on'); } catch (x) {} self.setState({}); } };
  }
'''
CSS = '''
.u-sec{display:flex;flex-direction:column;gap:10px;padding:16px 20px;border-bottom:1px solid #EAE6DE}
.u-sec h3{margin:0;font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#5F5A52;display:flex;align-items:center;gap:8px}
.u-num{width:20px;height:20px;border-radius:50%;background:#1F2B24;color:#FFFFFF;font:600 11px/20px 'IBM Plex Mono',monospace;text-align:center;flex:none;letter-spacing:0}
.u-note{margin:0;font-size:13px;line-height:1.45;color:#5F5A52}
.u-tbl{width:100%;border-collapse:collapse;font-size:13px}
.u-tbl th{font-weight:500;color:#5F5A52;text-align:left;padding:6px 10px;border-bottom:1px solid #DDD8CE;background:#FAF8F4}
.u-tbl td{padding:6px 10px;border-bottom:1px solid #EFEBE4;font-family:'IBM Plex Mono',monospace;font-size:12.5px}
.u-tbl .r{text-align:right}
.u-chip{font:500 12.5px 'IBM Plex Mono',monospace;height:28px;min-width:34px;padding:0 8px;border:1px solid #DDD8CE;border-radius:6px;background:#FFFFFF;color:#1C1B19;cursor:pointer;flex:none}
.u-chip:hover{background:#F3F1EC}
.u-chip[aria-pressed="true"]{background:#1F2B24;border-color:#1F2B24;color:#FFFFFF}
'''

def page(title, body, js, data, h):
    head = HEAD.replace('<title>Prostor — 2D editor</title>', '<title>%s</title>' % title).replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    return (head + CSS + '</style>\n</helmet>\n<div class="{{helpClass}}" style="font-family: \'IBM Plex Sans\', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: %dpx; display: flex; flex-direction: column">\n' % h
            + HDR + '\n' + body + '\n</div>\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":%d}}\'>\n' % h
            + data + '\n' + js.replace('  renderVals() {\n    var self = this, st = this.state', UNITJS + '  renderVals() {\n    return Object.assign(this.unitVals(), this.vals());\n  }\n  vals() {\n    var self = this, st = this.state', 1)
            + '\n</script>\n</body>\n</html>\n')

X = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>'
FILE = '<svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" fill="#F3F1EC" stroke="#1D4632" stroke-width="1.5" stroke-linejoin="round"></path><path d="M14 3v5h5" fill="none" stroke="#1D4632" stroke-width="1.5" stroke-linejoin="round"></path><text x="12" y="17" text-anchor="middle" font-size="5.2" font-weight="700" fill="#1D4632" font-family="IBM Plex Sans, sans-serif">DXF</text></svg>'
UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M5 20h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>'
DL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>'

def tip(t, cls=''):
    return '<button type="button" class="k-tip %s" aria-label="Objašnjenje">i<span class="k-pop" role="tooltip">%s</span></button>' % (cls, t)

def seg(lst, label, cls='ui-tabs ui-sm', extra=''):
    return ('<div role="radiogroup" aria-label="%s" class="%s" style="%s"><sc-for list="{{%s}}" as="o" hint-placeholder-count="3">'
            '<button type="button" role="radio" class="ui-tab" aria-checked="{{o.sel}}" onClick="{{o.pick}}">{{o.t}}</button></sc-for></div>') % (label, cls, extra, lst)

SVG = ('<svg viewBox="{{vb}}" role="img" aria-label="Skica prostora iz datoteke" style="width: 100%; height: 100%; display: block">'
       '<sc-for list="{{paths}}" as="q" hint-placeholder-count="12"><path d="{{q.d}}" fill="{{q.f}}" stroke="{{q.s}}" stroke-width="{{q.w}}" stroke-dasharray="{{q.da}}" opacity="{{q.op}}" stroke-linecap="round" stroke-linejoin="round"></path></sc-for>'
       '<sc-for list="{{texts}}" as="t" hint-placeholder-count="6"><text x="{{t.x}}" y="{{t.y}}" font-size="{{t.fs}}" fill="{{t.f}}" text-anchor="{{t.a}}" font-weight="{{t.fw}}" font-family="{{t.ff}}">{{t.t}}</text></sc-for></svg>')

BODY = '''<div style="position: relative; flex: 1; min-height: 860px; background: #E8E4DC">
  <div aria-hidden="true" style="position: absolute; inset: 0; background: rgba(28,27,25,0.42)"></div>
  <sc-if value="{{closed}}" hint-placeholder-val="{{ false }}"><div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center"><button type="button" class="ui-btn ui-default" onClick="{{reopen}}">''' + UP + '''Uvezi prostor (DXF, skener)</button></div></sc-if>
  <sc-if value="{{open}}" hint-placeholder-val="{{ true }}">
  <section role="dialog" aria-modal="true" aria-labelledby="uvoz-h" style="position: absolute; left: 40px; right: 40px; top: 20px; bottom: 20px; background: #FFFFFF; border-radius: 12px; box-shadow: 0 20px 50px rgba(0,0,0,0.28); display: flex; flex-direction: column; overflow: hidden">
    <header style="display: flex; align-items: center; gap: 14px; padding: 16px 20px; border-bottom: 1px solid #DDD8CE">
      <div style="display: flex; flex-direction: column; gap: 4px; min-width: 0; flex: 1">
        <h2 id="uvoz-h" style="margin: 0; font-size: 20px; font-weight: 600">Uvezi prostor iz crteža</h2>
        <p style="margin: 0; font-size: 13.5px; color: #5F5A52">DXF sa laserskog skenera, od arhitekte ili iz CAD-a. Pre učitavanja proveri skicu: zidove, uglove i koliko zidovi odstupaju od prave linije.</p>
      </div>
      <button type="button" class="ui-btn ui-ghost ui-icon" aria-label="Zatvori" onClick="{{close}}">''' + X + '''</button>
    </header>
    <div style="flex: 1; min-height: 0; display: flex">
      <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; padding: 14px 20px 16px">
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap">
          <span style="font-size: 12.5px; color: #5F5A52; margin-right: 4px">Primeri (fixtures/rooms):</span>
          <sc-for list="{{examples}}" as="x" hint-placeholder-count="10"><button type="button" class="u-chip" aria-pressed="{{x.sel}}" title="{{x.title}}" onClick="{{x.pick}}">{{x.t}}</button></sc-for>
        </div>
        <div style="display: flex; align-items: center; gap: 12px">
          <h3 style="margin: 0; font-size: 15px; font-weight: 600; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">Skica pre učitavanja · <span style="font-weight: 400; color: #5F5A52">{{roomName}}</span><span style="display: block; font-size: 12.5px; font-weight: 400; color: #5F5A52; white-space: normal; margin-top: 2px">{{about}}</span></h3>
          ''' + seg('modes', 'Prikaz skice', 'ui-tabs', 'width: 380px') + '''
        </div>
        <div style="position: relative; flex: 1; min-height: 0; border: 1px solid #DDD8CE; border-radius: 10px; background: #FBFAF7; background-image: linear-gradient(#EFEBE4 1px, transparent 1px), linear-gradient(90deg, #EFEBE4 1px, transparent 1px); background-size: 24px 24px; overflow: hidden">
          ''' + SVG + '''
          <sc-if value="{{noWalls}}" hint-placeholder-val="{{ false }}"><div class="ui-alert ui-warn" role="status" style="position: absolute; left: 12px; right: 12px; top: 12px; width: auto">Nijedan sloj nije označen kao <strong>Zidovi</strong>. Izaberi sloj sa zidovima desno, u koraku 2.</div></sc-if>
        </div>
        <sc-if value="{{hasRows}}" hint-placeholder-val="{{ true }}">
        <div style="border: 1px solid #DDD8CE; border-radius: 8px; overflow: auto; flex: none; max-height: 172px">
          <table class="u-tbl"><thead style="position: sticky; top: 0"><tr><th>Zid</th><th class="r">Dužina</th><th class="r">Ugao na početku</th><th class="r">Ravnost (max − min)</th><th class="r">Visak</th></tr></thead>
          <tbody><sc-for list="{{rows}}" as="r" hint-placeholder-count="4"><tr><td style="font-family: 'IBM Plex Sans', sans-serif; font-weight: 600">{{r.id}}</td><td class="r">{{r.len}}</td><td class="r" style="{{r.angStyle}}">{{r.ang}}</td><td class="r" style="{{r.flatStyle}}">{{r.flat}}</td><td class="r" style="{{r.plumbStyle}}">{{r.plumb}}</td></tr></sc-for></tbody></table>
        </div>
        </sc-if>
      </div>
      <aside aria-label="Podešavanja uvoza" style="width: 410px; flex: none; border-left: 1px solid #DDD8CE; overflow-y: auto; background: #FFFFFF">
        <div class="u-sec">
          <h3><span class="u-num">1</span>Datoteka</h3>
          <div style="display: flex; align-items: center; gap: 12px">''' + FILE + '''<div style="display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1"><strong style="font-size: 14px; font-family: 'IBM Plex Mono', monospace; font-weight: 500">{{fileName}}</strong><span style="font-size: 12.5px; color: #5F5A52">{{fileMeta}}</span><span style="font-size: 12.5px; color: #5F5A52">{{fileKind}} · {{ents}}</span></div></div>
          <button type="button" class="ui-btn ui-outline ui-sm" style="align-self: flex-start">''' + UP + '''Izaberi drugu datoteku</button>
          <label class="ui-label" style="margin-top: 4px"><span>Kontrolna mera''' + tip('Izmeri jedan zid metrom ili laserom i upiši meru. Ako se razlikuje od crteža, ceo crtež se skalira (crtež u cm ili pogrešne jedinice).') + '''</span>
            <div style="display: flex; align-items: center; gap: 10px"><span style="font-size: 13px; color: #5F5A52; flex: 1">{{wallALabel}}</span><input class="ui-input ui-num" inputmode="numeric" aria-label="Izmerena dužina zida A u mm" value="{{wallA}}" onInput="{{checkCh}}" style="width: 110px"><span style="font-size: 13px; color: #5F5A52">mm</span></div>
          </label>
          <p class="u-note">{{scaleNote}}</p>
        </div>
        <div class="u-sec">
          <h3><span class="u-num">2</span>Slojevi''' + tip('Kroj pogađa ulogu po imenu sloja (ZID, WALL, SCAN → zidovi; PROZOR, VRATA → otvori; kote, tekst, nameštaj → ne uvozi). Promeni ako je pogrešno — skica se odmah menja.') + '''</h3>
          <sc-for list="{{layers}}" as="l" hint-placeholder-count="4">
          <div style="display: flex; align-items: center; gap: 10px">
            <span style="{{l.dot}}" aria-hidden="true"></span>
            <div style="display: flex; flex-direction: column; min-width: 0; flex: 1"><span style="font: 500 13px 'IBM Plex Mono', monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{l.n}}</span><span style="font-size: 12px; color: #8A8378">{{l.cnt}}</span></div>
            <div role="radiogroup" aria-label="Uloga sloja {{l.n}}" class="ui-tabs ui-sm" style="width: 214px"><sc-for list="{{l.opts}}" as="o" hint-placeholder-count="3"><button type="button" role="radio" class="ui-tab" aria-checked="{{o.sel}}" onClick="{{o.pick}}">{{o.t}}</button></sc-for></div>
          </div>
          </sc-for>
        </div>
        <div class="u-sec">
          <h3><span class="u-num">3</span>Zidovi</h3>
          <sc-if value="{{scanner}}" hint-placeholder-val="{{ false }}"><p class="u-note">{{scanNote}}</p></sc-if>
          <sc-if value="{{notScanner}}" hint-placeholder-val="{{ true }}"><p class="u-note">{{cadNote}}</p></sc-if>
          <sc-if value="{{arch}}" hint-placeholder-val="{{ false }}"><div class="ui-alert ui-okay">U crtežu su 2 prostorije. Izabrana je <strong>Kuhinja</strong> (natpis u prostoriji) — klikni drugu prostoriju na skici da je promeniš.</div></sc-if>
          ''' + seg('keepOpts', 'Oblik zidova', 'ui-tabs ui-sm') + '''
          <p class="u-note">„Zadrži stvarni oblik“: elementi ostaju pravi, a Kroj pokazuje gde su zazori i šta treba za montažu (lajsna, skrojavanje, silikon). „Ispravi“: zidovi postaju prave linije, bez upozorenja.</p>
        </div>
        <div class="u-sec">
          <h3><span class="u-num">4</span>Merenja kojih nema u crtežu''' + tip('2D crtež nema visinu: nagib zida (visak) i pad poda izmeri libelom ili laserom. Nije obavezno — upozorenja za njih se pojavljuju tek kad ih upišeš.') + '''</h3>
          <sc-if value="{{hasPlumb}}" hint-placeholder-val="{{ true }}">
          <div style="display: flex; flex-direction: column; gap: 6px"><span style="font: 500 13px 'IBM Plex Sans', sans-serif">Visak — vrh zida u odnosu na dno (mm, + = ka prostoriji)</span>
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px"><sc-for list="{{plumbIn}}" as="p" hint-placeholder-count="4"><label style="display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600">{{p.id}}<input class="ui-input ui-num" inputmode="numeric" aria-label="Visak zida {{p.id}} u mm" value="{{p.v}}" placeholder="0" onInput="{{p.ch}}" style="height: 32px; padding: 2px 8px; font-size: 13px"></label></sc-for></div>
          </div>
          </sc-if>
          <label class="ui-label"><span>Pod — razlika duž zida A (mm)</span><input class="ui-input ui-num" inputmode="numeric" value="{{floorV}}" placeholder="0" onInput="{{floorCh}}" style="width: 110px"></label>
        </div>
      </aside>
    </div>
    <footer style="display: flex; align-items: center; gap: 12px; padding: 14px 20px; border-top: 1px solid #DDD8CE; background: #FAF8F4">
      <span style="font-size: 14px; font-weight: 500">{{sum}}</span>
      <span style="font-size: 13px; font-weight: 500; padding: 3px 10px; border-radius: 999px; {{warnStyle}}">{{warnTxt}}</span>
      <span style="flex: 1"></span>
      <span style="font-size: 12.5px; color: #5F5A52; max-width: 360px; text-align: right">Elementi koji već postoje ostaju na svojim zidovima (zidovi se uparuju po dužini).</span>
      <button type="button" class="ui-btn ui-outline" onClick="{{close}}">Otkaži</button>
      <sc-if value="{{canLoad}}" hint-placeholder-val="{{ true }}"><a href="ProstorZidovi.dc.html" class="ui-btn ui-default">''' + DL + '''{{loadTxt}}</a></sc-if>
      <sc-if value="{{cantLoad}}" hint-placeholder-val="{{ false }}"><button type="button" class="ui-btn ui-default" disabled>{{loadTxt}}</button></sc-if>
    </footer>
  </section>
  </sc-if>
</div>'''

if __name__ == '__main__':
    data = build()
    js = open(os.path.dirname(os.path.abspath(__file__)) + '/uvoz.js').read()
    html = page('Kroj — uvoz prostora (DXF)', BODY, js, 'var ROOMS = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';', 920)
    open(RR + 'design/UvozProstora.dc.html', 'w').write(html)
    print(len(html))

SEL = ('<div style="position: relative"><button type="button" role="combobox" aria-haspopup="listbox" aria-expanded="{{it.open}}" onClick="{{it.toggle}}" onKeyDown="{{it.key}}" class="ui-select ui-trigger">{{it.label}}</button>'
       '<sc-if value="{{it.isOpen}}" hint-placeholder-val="{{ false }}"><div role="listbox" class="ui-listbox" style="{{it.box}}"><sc-for list="{{it.opts}}" as="o" hint-placeholder-count="4"><button type="button" role="option" aria-selected="{{o.sel}}" onClick="{{o.pick}}" class="ui-option"><span>{{o.t}}</span><sc-if value="{{o.on}}" hint-placeholder-val="{{ false }}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg></sc-if></button></sc-for></div></sc-if></div>')
ICON = lambda d: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="%s" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>' % d
BODY2 = '''<div style="position: relative; flex: 1; min-height: 860px; background: #FBFAF7; background-image: linear-gradient(#EFEBE4 1px, transparent 1px), linear-gradient(90deg, #EFEBE4 1px, transparent 1px); background-size: 25px 25px; overflow: hidden" onClick="{{closePop}}">
  <svg viewBox="-450 -3700 5100 4800" role="img" aria-label="Plan: zid A neravan, 5 mesta za montažu označeno brojevima" style="position: absolute; left: 404px; top: 50px; width: calc(100% - 404px - 320px); height: calc(100% - 50px)">
    <sc-for list="{{paths}}" as="q" hint-placeholder-count="20"><path d="{{q.d}}" fill="{{q.f}}" stroke="{{q.s}}" stroke-width="{{q.w}}" stroke-dasharray="{{q.da}}" opacity="{{q.op}}" stroke-linecap="round" stroke-linejoin="round" fill-rule="evenodd"></path></sc-for>
    <sc-for list="{{texts}}" as="t" hint-placeholder-count="10"><text x="{{t.x}}" y="{{t.y}}" font-size="{{t.fs}}" fill="{{t.f}}" text-anchor="{{t.a}}" font-weight="{{t.fw}}" font-family="{{t.ff}}">{{t.t}}</text></sc-for>
    <sc-for list="{{hits}}" as="h" hint-placeholder-count="5"><circle cx="{{h.cx}}" cy="{{h.cy}}" r="150" fill="transparent" style="cursor: pointer" role="button" aria-label="{{h.label}}" onClick="{{h.pick}}"></circle></sc-for>
  </svg>
  <div role="toolbar" aria-label="Alati" style="position: absolute; left: 8px; top: 8px; display: flex; align-items: center; gap: 2px; padding: 4px; background: #FFFFFF; border-radius: 10px; box-shadow: 0 4px 14px rgba(28,27,25,.10)">
    <button type="button" class="k-ib" data-tip="Izaberi i pomeri (V)" aria-label="Izaberi i pomeri">''' + ICON('M5 3l14 8-6 2-2 6z') + '''</button>
    <button type="button" class="k-ib" data-tip="Crtaj zidove (W)" aria-label="Crtaj zidove">''' + ICON('M4 20h16M4 20V8M20 20V8M4 8h16') + '''</button>
    <span class="ui-vsep"></span>
    <button type="button" class="k-ib" data-tip="Uvezi prostor (DXF, skener)" aria-label="Uvezi prostor">''' + ICON('M12 15V4M7 9l5-5 5 5M5 20h14') + '''</button>
    <button type="button" class="k-ib" aria-pressed="{{exPressed}}" onClick="{{toggleEx}}" data-tip="Odstupanja zidova ×20" aria-label="Prikaži odstupanja zidova uvećano 20 puta" style="width: auto; padding: 0 10px; font: 500 13px 'IBM Plex Sans', sans-serif">''' + ICON('M3 17c3-4 5-4 9-2s6 2 9-2M3 21h18') + '''Odstupanja ×20</button>
  </div>
  <sc-if value="{{panel}}" hint-placeholder-val="{{ true }}">
  <aside aria-label="Izabrano mesto za montažu" style="position: absolute; right: 8px; top: 8px; width: 304px; max-height: calc(100% - 16px); overflow-y: auto; background: #FFFFFF; border-radius: 10px; box-shadow: 0 4px 14px rgba(28,27,25,.10); box-sizing: border-box; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 12px">
    <div style="display: flex; align-items: flex-start; gap: 10px">
      <span style="width: 26px; height: 26px; border-radius: 50%; background: #C2410C; color: #FFFFFF; font: 700 13px/26px 'IBM Plex Mono', monospace; text-align: center; flex: none">{{selN}}</span>
      <div style="display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1"><span style="font-size: 12px; color: #5F5A52; letter-spacing: .04em; text-transform: uppercase">Montaža</span><strong style="font-size: 15px; font-weight: 600">{{selTitle}}</strong><span style="font-size: 13px; color: #5F5A52">{{selSub}}</span></div>
      <button type="button" class="ui-btn ui-ghost ui-icon ui-sm" aria-label="Zatvori panel" onClick="{{closePanel}}">''' + X + '''</button>
    </div>
    <sc-if value="{{isWallSel}}" hint-placeholder-val="{{ true }}">
    <div style="display: flex; flex-direction: column; gap: 6px">
      <span style="font: 500 13px 'IBM Plex Sans', sans-serif">Ravnost zida A''' + tip('Linija = stvarni zid (merenje), isprekidana = leđa elemenata, narandžasto = zazor između elementa i zida. Vertikalno uvećano: ceo opseg je 18 mm.', 'k-l') + '''</span>
      <svg viewBox="0 0 268 120" role="img" aria-label="Profil zida A: izbočen do 11 mm, leđa elemenata 10,9 mm od prave linije" style="width: 100%; height: auto; background: #FAF8F4; border: 1px solid #EAE6DE; border-radius: 6px">
        <sc-if value="{{chart.hasSel}}" hint-placeholder-val="{{ true }}"><rect x="{{chart.selX}}" y="0" width="{{chart.selW}}" height="104" fill="#FFF1E8"></rect></sc-if>
        <line x1="4" x2="264" y1="{{chart.zero}}" y2="{{chart.zero}}" stroke="#BDB6AA" stroke-width="1"></line>
        <path d="{{chart.gap}}" fill="#E07A45" opacity="0.45"></path>
        <line x1="4" x2="264" y1="{{chart.back}}" y2="{{chart.back}}" stroke="#6B4A33" stroke-width="1.4" stroke-dasharray="4 3"></line>
        <path d="{{chart.line}}" fill="none" stroke="#1C1B19" stroke-width="1.8"></path>
        <text x="6" y="116" font-size="9.5" fill="#5F5A52" font-family="IBM Plex Mono, monospace">0</text><text x="262" y="116" font-size="9.5" fill="#5F5A52" text-anchor="end" font-family="IBM Plex Mono, monospace">3800</text>
        <text x="262" y="{{chart.back}}" dy="-4" font-size="9.5" fill="#6B4A33" text-anchor="end" font-family="IBM Plex Sans, sans-serif">leđa elemenata +10,9</text>
        <text x="6" y="{{chart.zero}}" dy="11" font-size="9.5" fill="#8A8378" font-family="IBM Plex Sans, sans-serif">prava linija zida</text>
      </svg>
    </div>
    </sc-if>
    <p style="margin: 0; font-size: 13px; line-height: 1.45; color: #3D3A35">{{selNote}}</p>
    <sc-for list="{{items}}" as="it" hint-placeholder-count="2">
    <label class="ui-label"><span>{{it.band}}</span>''' + SEL + '''<span style="font-size: 12px; font-weight: 400; color: #8A8378">{{it.sugg}} · možeš izabrati drugo</span></label>
    </sc-for>
  </aside>
  </sc-if>
  <section aria-label="Provera i montaža" style="position: absolute; left: 8px; bottom: 8px; width: 392px; background: #FFFFFF; border-radius: 10px; box-shadow: 0 4px 14px rgba(28,27,25,.10); overflow: hidden">
    <button type="button" aria-expanded="{{checkOpen}}" onClick="{{toggleCheck}}" style="display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 14px; border: 0; background: #FBE3D3; color: #7C2D0A; font: 600 14px 'IBM Plex Sans', sans-serif; cursor: pointer; text-align: left"><span style="width: 20px; height: 20px; border-radius: 50%; background: #C2410C; color: #FFFFFF; font: 700 12px/20px 'IBM Plex Sans'; text-align: center">!</span><span style="flex: 1">{{count}} mesta za montažu</span><span style="font-weight: 400; font-size: 12.5px">{{activeTxt}}</span></button>
    <sc-if value="{{check}}" hint-placeholder-val="{{ true }}">
    <div style="display: flex; flex-direction: column; padding: 6px; gap: 4px; max-height: 330px; overflow-y: auto">
      <sc-for list="{{list}}" as="p" hint-placeholder-count="5">
      <button type="button" aria-pressed="{{p.sel}}" onClick="{{p.pick}}" style="display: flex; gap: 10px; align-items: flex-start; width: 100%; padding: 8px; border: 1px solid transparent; border-radius: 8px; background: #FFFFFF; font: inherit; text-align: left; cursor: pointer; {{p.style}}">
        <span style="width: 22px; height: 22px; border-radius: 50%; background: #C2410C; color: #FFFFFF; font: 700 12px/22px 'IBM Plex Mono', monospace; text-align: center; flex: none">{{p.n}}</span>
        <span style="display: flex; flex-direction: column; gap: 3px; min-width: 0"><strong style="font-size: 13.5px; font-weight: 600">{{p.title}}</strong><span style="font-size: 12.5px; color: #5F5A52">{{p.sub}}</span>
          <span style="display: flex; flex-wrap: wrap; gap: 4px"><sc-for list="{{p.chips}}" as="c" hint-placeholder-count="2"><span style="font-size: 12px; font-weight: 500; padding: 1px 8px; border-radius: 999px; {{c.style}}">{{c.t}}</span></sc-for></span></span>
      </button>
      </sc-for>
    </div>
    <div style="border-top: 1px solid #EAE6DE; padding: 10px 14px 12px; display: flex; flex-direction: column; gap: 6px; background: #FAF8F4">
      <span style="font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #5F5A52">Za montažu · ide u repro materijal i montažni list</span>
      <sc-for list="{{mat}}" as="m" hint-placeholder-count="4"><div style="display: flex; gap: 10px; font-size: 13px"><span style="flex: 1">{{m.t}}</span><span style="font-family: 'IBM Plex Mono', monospace; font-size: 12.5px; color: #3D3A35; text-align: right">{{m.q}}</span></div></sc-for>
    </div>
    </sc-if>
  </section>
</div>'''

if __name__ == '__main__':
    js2 = open(os.path.dirname(os.path.abspath(__file__)) + '/zidovi.js').read()
    d8 = {'08-kombinovano': data['08-kombinovano']}
    d8['08-kombinovano'] = {k: v for k, v in d8['08-kombinovano'].items() if k != 'raw'}
    html2 = page('Kroj — prostor: neravni zidovi i montaža', BODY2, js2, 'var ROOMS = ' + json.dumps(d8, ensure_ascii=False, separators=(',', ':')) + ';', 920)
    open(RR + 'design/ProstorZidovi.dc.html', 'w').write(html2)
    print(len(html2))
