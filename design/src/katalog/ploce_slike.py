"""Board KatalogPloceSlike: Katalog i cene → Ploče (paleta) with the real seed pictures (fixtures/seed), every picture shown
the same way: a 4:3 tile, centre crop (object-fit: cover), whatever the source size (user 2026-12-02: "jedna slika iverice
veća, jedna manja, nesrazmerno"). Also writes the 4:3 crops to design/assets/katalog/ploce/.
python3 design/src/katalog/ploce_slike.py"""
import os, sys, csv
from PIL import Image
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
sys.path.insert(0, os.path.dirname(__file__)); import gen as K

def rows():
    out = []
    for r in csv.DictReader(open(R + 'fixtures/seed/ploce.csv', encoding='utf-8'), delimiter=';'):
        out.append(r)
    return out

def crop43(src, dst):
    im = Image.open(src).convert('RGB'); w, h = im.size
    if w / h > 4 / 3: nw, nh = int(h * 4 / 3), h
    else: nw, nh = w, int(w * 3 / 4)
    x, y = (w - nw) // 2, (h - nh) // 2
    im.crop((x, y, x + nw, y + nh)).resize((480, 360), Image.LANCZOS).save(dst, quality=84)

GROUPS = [('iverica', 'Iverica'), ('mdf', 'MDF'), ('radna-ploca', 'Radne ploče'), ('poledjina', 'Poleđina (HDF)')]
SUP = {'Kastor d.o.o.': 'Kastor', 'Pinoles d.o.o.': 'Pinoles'}
UNIT = {'ploca': 'ploča', 'm': 'm'}

def money(s):
    v = float(s.replace(',', '.')); i = int(round(v))
    return '{:,}'.format(i).replace(',', '.') + ',' + ('%02d' % round((v - int(v)) * 100))

def card(r):
    pic = os.path.splitext(r['slika'])[0]
    return '''<div class="c-card" role="button" tabindex="0" aria-label="%(n)s">
  <div class="c-pic"><img src="assets/katalog/ploce/%(p)s.jpg" alt="%(n)s"></div>
  <div style="display: flex; flex-direction: column; gap: 3px; padding: 10px 12px 12px; flex: 1">
    <strong style="font-size: 13.5px; font-weight: 600; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 35px">%(n)s</strong>
    <span class="c-x" style="color: #8A8378; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">%(c)s · %(m)s</span>
    <span style="font-size: 12px; color: #1D4632">%(s)s</span>
    <span style="display: flex; align-items: baseline; gap: 4px; margin-top: auto; padding-top: 4px; white-space: nowrap"><strong class="c-x" style="font-size: 14px; font-weight: 600; color: #1C1B19">%(pr)s</strong><span style="font-size: 12px; color: #5F5A52">/ %(u)s</span></span>
  </div>
</div>''' % {'n': r['naziv'], 'p': pic, 'c': r['sifra'], 'm': r['proizvodjac'], 's': SUP.get(r['dobavljac'], r['dobavljac']), 'pr': money(r['cena_rsd']), 'u': UNIT.get(r['jedinica'], r['jedinica'])}

CSS = '''.c-pic{position:relative;aspect-ratio:4/3;overflow:hidden;background:#F7F5F0;border-bottom:1px solid #EFEBE4}
.c-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;display:block}
.c-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px;align-items:stretch}
.c-rule{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.c-src{height:120px;display:flex;align-items:center;justify-content:center;background:repeating-conic-gradient(#EEEAE2 0 25%,#FAF8F4 0 50%) 0 0/16px 16px;border-radius:6px}
'''

def board():
    rs = rows()
    for p, _ in [('k-aw0074', 0), ('k-w10300', 0), ('p-cool121', 0)]:
        im = Image.open(R + 'fixtures/seed/slike/%s.jpg' % p).convert('RGB'); im.thumbnail((200, 200)); im.save(R + 'design/assets/katalog/ploce/orig-%s.jpg' % p, quality=84)
    for r in rs: crop43(R + 'fixtures/seed/slike/' + r['slika'], R + 'design/assets/katalog/ploce/' + os.path.splitext(r['slika'])[0] + '.jpg')
    nav = ''.join('<button type="button" class="k-mi" aria-current="%s" style="display: flex; align-items: center"><span style="flex: 1">%s</span><span class="c-x" style="font-size: 11.5px; color: #8A8378">%s</span></button>' % ('page' if t == 'Ploče' else 'false', t, n)
                  for t, n in [('Ploče', len(rs)), ('Kant', 2), ('Okov', 9), ('Repro materijal', 1), ('Usluge', 0), ('Aparati', 0), ('Dobavljači', 2), ('Pravila obračuna', '')])
    groups = ''
    for g, t in GROUPS:
        items = [r for r in rs if r['vrsta'] == g]
        if not items: continue
        groups += '<section style="display: flex; flex-direction: column; gap: 10px"><h2 style="margin: 0; font-size: 15px; display: flex; gap: 8px; align-items: baseline">%s <span class="c-x" style="color: #8A8378; font-weight: 500">%d</span></h2><div class="c-cards">%s</div></section>\n' % (t, len(items), ''.join(card(r) for r in items))
    ex = [('k-aw0074', 'uspravna 582 × 800'), ('k-w10300', 'kvadrat 800 × 800'), ('p-cool121', 'uspravna 533 × 800, bela')]
    rule = '''<section aria-label="Pravilo za slike ploča" style="background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px">
  <h2 style="margin: 0; font-size: 15px">Pravilo: svaka slika ploče je isti pravougaonik 4 : 3</h2>
  <p style="margin: 0; font-size: 13.5px; color: #5F5A52; line-height: 1.5">Slike sa sajtova dobavljača dolaze u raznim merama (uspravne, kvadratne, sa belim rubom). U paleti, tabeli, kartici artikla i u 3D kvadratićima slika se uvek <strong style="color: #1C1B19">iseca iz sredine</strong> i popunjava ceo okvir — nikad se ne razvlači i ne menja visinu kartice. Original ostaje sačuvan (otvara se klikom u kartici artikla).</p>
  <div class="c-rule">''' + ''.join('''<div style="display: flex; flex-direction: column; gap: 6px"><div class="c-src" style="gap: 14px"><img src="assets/katalog/ploce/orig-%s.jpg" alt="Original" style="max-height: 100px; max-width: 100px; border: 1px solid #BDB6AA; display: block"><span style="font-size: 18px; color: #5F5A52">→</span><img src="assets/katalog/ploce/%s.jpg" alt="Isečak 4 : 3" style="width: 96px; height: 72px; object-fit: cover; border: 1px solid #BDB6AA; border-radius: 4px; display: block"></div><span style="font-size: 12.5px; color: #5F5A52">Original: %s → isečak 4 : 3</span></div>''' % (p, p, t) for p, t in ex) + '''</div>
</section>'''
    body = '''<div style="font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 2120px; display: flex; flex-direction: column">
''' + K.HDR + '''
<div style="flex: 1; display: grid; grid-template-columns: 250px minmax(0, 1fr)">
  <nav aria-label="Radionica" style="background: #FFFFFF; border-right: 1px solid #DDD8CE; padding: 16px 12px; display: flex; flex-direction: column; gap: 2px">
    <div style="padding: 10px 10px 4px; font-size: 11.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #5F5A52">Katalog i cene</div>
    ''' + nav + '''
  </nav>
  <main style="padding: 22px 28px 60px; display: flex; flex-direction: column; gap: 16px; min-width: 0">
    <div style="display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap">
      <div style="flex: 1; min-width: 300px"><h1 style="margin: 0; font-size: 28px; display: flex; align-items: center; gap: 10px">Ploče <span class="c-x" style="font-size: 15px; color: #8A8378; font-weight: 500">''' + str(len(rs)) + '''</span></h1><p style="margin: 4px 0 0; font-size: 14.5px; color: #5F5A52">Iverica, MDF, HDF i radne ploče. Slika je sken dekora — ista ide u 3D.</p></div>
      <button type="button" class="ui-btn ui-outline">''' + K.UP + '''Uvezi</button><button type="button" class="ui-btn ui-outline">''' + K.DOWN + '''Izvezi</button><button type="button" class="ui-btn ui-default">''' + K.PLUS + '''Dodaj</button>
    </div>
    <div style="display: flex; align-items: center; gap: 8px"><span style="flex: 1"></span><div role="radiogroup" aria-label="Prikaz" class="ui-tabs" style="width: 200px"><button type="button" role="radio" class="ui-tab" aria-checked="true">Paleta</button><button type="button" role="radio" class="ui-tab" aria-checked="false">Tabela</button></div></div>
    ''' + rule + '''
    ''' + groups + '''
  </main>
</div>
</div>'''
    head = K.HEAD.replace('<title>Prostor — 2D editor</title>', '<title>Kroj — Katalog i cene · Ploče (slike iz kataloga)</title>').replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    return head + K.ACSS + K.CSS + CSS + '</style>\n</helmet>\n' + body + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":2120}}\'>\nclass Component extends DCLogic { renderVals() { return {}; } }\n</script>\n</body>\n</html>\n'

if __name__ == '__main__':
    os.makedirs(R + 'design/assets/katalog/ploce', exist_ok=True)
    open(R + 'design/KatalogPloceSlike.dc.html', 'w').write(board()); print('ok')
