"""3D Izgled za kupca with the workshop catalogue (Claude Code request 2026-12-02, docs/CLAUDE_DESIGN_REQUESTS.md
"3D Izgled — Korpus za ceo projekat, ploče samo iz kataloga radionice").
python3 design/src/katalog3d/gen.py → design/Pogled3DKatalog.dc.html (from design/Pogled3D.dc.html),
design/Pogled3DPrazanKatalog.dc.html (empty catalogue crop) and swatch crops in design/assets/katalog/ (from fixtures/seed/slike).
Catalogue = fixtures/seed/ploce.csv (Kastor, Pinoles); W10300 is shown at both suppliers (the "one board at both" state)."""
import os, sys, json
from PIL import Image
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'

# name, scene fill, swatch picture, suppliers, full name (as in the catalogue)
BOARDS = [
  ['Bela W10300', '#F4F3EC', 'k-w10300', 'Kastor, Pinoles', 'Iverica 18 bela W10300 SD'],
  ['Grafit 0074', '#5A544E', 'k-aw0074', 'Kastor', 'Iverica 18 grafit 0074 Terra'],
  ['Loftec F76001', '#9AA0A3', 'k-f76001', 'Kastor', 'Iverica 18 Loftec F76001 SD'],
  ['MDF bela P001', '#F7F7F5', 'k-p001', 'Kastor', 'MDF 18 soft mat bela P001'],
  ['Hrast H1316', 'url(#mOak)', 'p-h1316', 'Pinoles', 'Iverica 18 hrast bookmatch H1316'],
  ['MDF kašmir 5981', '#CDC5BD', 'p-mdf5981', 'Pinoles', 'MDF 18 kašmir ultra mat 5981'],
]
TOPS = [
  ['Silver D301', '#B4B6B6', 'k-d301', 'Kastor', 'Radna ploča 38 silver D301'],
  ['Braon Sierra F049', '#8C7866', 'k-f049', 'Kastor', 'Radna ploča 38 braon Sierra F049'],
  ['Bela dina K215', 'url(#mQuartz)', 'p-k215', 'Pinoles', 'Radna ploča 38 bela dina K215'],
  ['Granit antracit K203', 'url(#mGranite)', 'p-k203', 'Pinoles', 'Radna ploča 38 granit antracit K203'],
]

def crops():
    os.makedirs(R + 'design/assets/katalog', exist_ok=True)
    for b in BOARDS + TOPS:
        im = Image.open(R + 'fixtures/seed/slike/%s.jpg' % b[2]).convert('RGB'); w, h = im.size; s = min(w, h)
        im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((120, 120), Image.LANCZOS).save(R + 'design/assets/katalog/%s.jpg' % b[2], quality=86)

TIPCSS = '''.c-sw{position:relative}
.c-sw::after{content:attr(data-tip);position:absolute;left:0;bottom:calc(100% + 8px);background:#1F2B24;color:#F3F1EC;font:500 12px/1.45 'IBM Plex Sans',sans-serif;padding:6px 9px;border-radius:6px;white-space:pre;opacity:0;pointer-events:none;z-index:90;text-align:left}
.c-sw:hover::after,.c-sw.c-show::after{opacity:1}
'''

KORPUS = '''      <div style="display: flex; flex-direction: column; gap: 8px">
        <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px"><span style="font-size: 13px; font-weight: 600">Korpus</span><span style="font-size: 12px; color: #5F5A52; text-align: right">{{ko.cur}} · svi elementi</span></div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px; padding-top: 2px"><sc-for list="{{ko.opts}}" as="mo" hint-placeholder-count="6"><button type="button" class="{{mo.cls}}" aria-pressed="{{mo.sel}}" aria-label="Korpus: {{mo.name}}" data-tip="{{mo.tip}}" onClick="{{mo.pick}}" style="{{mo.style}}; width: 36px; height: 36px"></button></sc-for><button type="button" class="c-sw" aria-label="Sve ploče iz kataloga" data-tip="Sve ploče iz kataloga" style="width: 36px; height: 36px; border-radius: 8px; border: 1.5px dashed #BDB5A6; background: #FFFFFF; color: #5F5A52; cursor: pointer; font-size: 17px">+</button></div>
        <span style="font-size: 12px; color: #5F5A52">2 elementa imaju svoj korpus (Element → Korpus)</span>
      </div>
'''

def build():
    s = open(R + 'design/Pogled3D.dc.html').read()
    assert 'Pogled3DKatalog' not in s and 'fr.oneOpts' in s
    s = s.replace('<title>', '<title>Ploče iz kataloga radionice · ', 1)
    s = s.replace('</style>', TIPCSS + '</style>', 1)
    # Korpus right under Fronte
    a = '      <sc-for list="{{matGroups}}" as="mg"'; assert s.count(a) == 1
    s = s.replace(a, KORPUS + a)
    # swatches: catalogue tooltip (name + suppliers) instead of title
    s = s.replace('aria-label="{{mo.name}}" title="{{mo.name}}" onClick="{{mo.pick}}" style="{{mo.style}}"></button></sc-for><button type="button" aria-label="Više dekora" title="Više dekora"',
                  'class="c-sw" aria-label="{{mo.name}}" data-tip="{{mo.tip}}" onClick="{{mo.pick}}" style="{{mo.style}}"></button></sc-for><button type="button" class="c-sw" aria-label="Dekori fronti" data-tip="Dekori fronti — sve ploče iz kataloga"')
    s = s.replace('aria-label="{{g.label}}: {{mo.name}}" title="{{mo.name}}"', 'class="c-sw" aria-label="{{g.label}}: {{mo.name}}" data-tip="{{mo.tip}}"')
    s = s.replace('<button type="button" aria-pressed="{{mo.sel}}" aria-label="{{mo.name}}" title="{{mo.name}}" onClick="{{mo.pick}}" style="{{mo.style}}"></button>',
                  '<button type="button" class="c-sw" aria-pressed="{{mo.sel}}" aria-label="{{mo.name}}" data-tip="{{mo.tip}}" onClick="{{mo.pick}}" style="{{mo.style}}"></button>')
    # data
    fr = [[b[0], b[1], b[4]] for b in BOARDS]; wt = [[b[0], b[1], b[4]] for b in TOPS]
    sw = {b[1]: 'url(assets/katalog/%s.jpg) center / cover' % b[2] for b in BOARDS + TOPS}
    tip = {b[0]: b[4] + '\nDobavljač' + ('i' if ',' in b[3] else '') + ': ' + b[3] for b in BOARDS + TOPS}
    a = s.index('var FRONTS = '); b = s.index('\n', a); s = s[:a] + 'var FRONTS = ' + json.dumps(fr, ensure_ascii=False) + ';' + s[b:]
    a = s.index('var WTOPS = '); b = s.index('\n', a); s = s[:a] + 'var WTOPS = ' + json.dumps(wt, ensure_ascii=False) + ';' + s[b:]
    a = s.index('var SW = {'); b = s.index('\n', a)
    s = s[:b] + '\nObject.assign(SW, ' + json.dumps(sw) + ');\nvar TIP = ' + json.dumps(tip, ensure_ascii=False) + ';\nvar tipOf = function (n) { return TIP[n] || n; };' + s[b:]
    # no ready combinations / no app palette; fronts start at H1316, korpus W10300
    s = s.replace("var PRE = [['Dvobojno: donji i visoki · gornji', 4, 0, 4], ['Tamno dole, svetlo gore', 3, 0, 3], ['Drvo dole, kašmir gore', 5, 1, 5], ['Tri dekora', 4, 0, 1]];", 'var PRE = [];')
    s = s.replace("this.state = { mode: 'solid', inst: true, view: 'real', light: 'day', front: 0,", "this.state = { mode: 'solid', inst: true, view: 'real', light: 'day', front: 5, korpus: 0,")
    # tips into the option objects
    s = s.replace("return { name: m[0], sel: gi[g] === i ? 'true' : 'false',", "return { name: m[0], tip: tipOf(m[0]), sel: gi[g] === i ? 'true' : 'false',")
    s = s.replace("oneOpts: FRONTS.map(function (m, i) { return { name: m[0], sel:", "oneOpts: FRONTS.map(function (m, i) { return { name: m[0], tip: tipOf(m[0]), sel:")
    s = s.replace("opts: list.map(function (m, i) { return { name: m[0], sel:", "opts: list.map(function (m, i) { return { name: m[0], tip: tipOf(m[0]), sel:")
    s = s.replace("      matGroups: [", """      ko: { cur: FRONTS[st.korpus][2], opts: FRONTS.map(function (m, i) { return { name: m[0], tip: tipOf(m[0]), cls: 'c-sw' + (i === 0 ? ' c-show' : ''), sel: st.korpus === i ? 'true' : 'false', style: swatch(m[1], st.korpus === i), pick: function () { self.setState({ korpus: i }); } }; }) },
      matGroups: [""", 1)
    for x in ['ko:', 'tipOf(m[0])', 'var PRE = [];', 'Korpus', 'assets/katalog/k-w10300.jpg']: assert x in s, x
    assert s.count('tip: tipOf') == 4, s.count('tip: tipOf')
    return s

EMPTY = '''<div style="font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 300px; padding: 20px; box-sizing: border-box">
  <div style="width: 340px; background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; padding: 18px; display: flex; flex-direction: column; gap: 16px">
    <h2 style="margin: 0; font-size: 18px">Izgled za kupca</h2>
    <p style="margin: 0; font-size: 12.5px; color: #8A8378">Stanje: radionica još nema ploča u katalogu.</p>
''' + ''.join('''    <div style="display: flex; flex-direction: column; gap: 6px">
      <span style="font-size: 13px; font-weight: 600">%s</span>
      <span style="font-size: 13px; color: #5F5A52">U katalogu još nema ploča — <a href="Katalog.dc.html" style="color: #2E6B4E; font-weight: 600">Katalog i cene → Ploče</a></span>
    </div>
''' % t for t in ['Fronte', 'Korpus', 'Radna ploča']) + '''  </div>
</div>'''

def empty():
    sys.path.insert(0, R + 'design/src/katalog'); import gen as K
    head = K.HEAD.replace('<title>Prostor — 2D editor</title>', '<title>3D — prazan katalog</title>').replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    return head + '</style>\n</helmet>\n' + EMPTY + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":400,"height":300}}\'>\nclass Component extends DCLogic { renderVals() { return {}; } }\n</script>\n</body>\n</html>\n'

if __name__ == '__main__':
    crops()
    open(R + 'design/Pogled3DKatalog.dc.html', 'w').write(build())
    open(R + 'design/Pogled3DPrazanKatalog.dc.html', 'w').write(empty())
    print('ok')
