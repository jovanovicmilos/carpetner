"""Board StilMeko: Kroj soft styleguide (user 2026-12-15 sent a „Product UI Styleguide“ picture: „više bih voleo kad bismo
koristili ovaj styleguide“). Tokens in design/src/stil/soft.css; this board shows them as Kroj components.
python3 design/src/stil/guide.py → design/StilMeko.dc.html"""
import os, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
sys.path.insert(0, R + 'design/src/katalog'); import gen as K

CSS = open(R + 'design/src/stil/soft.css').read() + r'''
.ks{font-family:'IBM Plex Sans',system-ui,sans-serif;color:var(--ks-ink);background-color:var(--ks-bg);background-image:linear-gradient(rgba(60,54,44,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(60,54,44,.045) 1px,transparent 1px);background-size:32px 32px;min-height:1500px;padding:40px 48px;box-sizing:border-box}
.ks *{box-sizing:border-box}
.ks h1{margin:0 0 28px;font-size:64px;font-weight:600;letter-spacing:-.035em}
.ks h2{margin:0 0 14px;font-size:20px;font-weight:600}
.ks-grid{display:grid;grid-template-columns:1fr 1fr;gap:36px 56px}
.ks-sub{font:500 12px 'IBM Plex Mono',monospace;color:var(--ks-ink-2)}
.ks-sw{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:14px}
.ks-blob{width:96px;height:96px;border-radius:30px;box-shadow:var(--ks-e2)}
.ks-row{display:flex;flex-wrap:wrap;gap:22px;align-items:flex-start}
.ks-type div{display:flex;align-items:baseline;justify-content:space-between;border-bottom:1px solid var(--ks-border);padding:6px 0}
.ks-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 22px;border:0;border-radius:999px;background:var(--ks-mint);color:var(--ks-ink);font:600 15px 'IBM Plex Sans',sans-serif;box-shadow:var(--ks-e2);cursor:pointer}
.ks-btn.hov{background:var(--ks-mint-2);box-shadow:var(--ks-e2),0 0 18px rgba(141,217,187,.6)}
.ks-btn.sec{background:var(--ks-surface)}
.ks-btn[disabled]{background:var(--ks-grey);color:#9A958B;box-shadow:var(--ks-in);cursor:not-allowed}
.ks-in{display:flex;align-items:center;gap:8px;height:52px;padding:0 18px;border-radius:999px;background:var(--ks-surface);box-shadow:var(--ks-in);font-size:15px;color:#9A958B}
.ks-in.f{box-shadow:var(--ks-in),var(--ks-ring);color:var(--ks-ink)}
.ks-chip{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 14px;border-radius:999px;background:var(--ks-surface);box-shadow:var(--ks-e1);font-size:14px}
.ks-chip.on{background:var(--ks-mint);color:var(--ks-mint-ink);font-weight:600}
.ks-chip.off{background:var(--ks-grey);color:#9A958B;box-shadow:none}
.ks-seg{align-self:flex-start;display:inline-flex;gap:2px;padding:4px;border-radius:999px;background:var(--ks-surface-2);box-shadow:var(--ks-in)}
.ks-seg span{padding:8px 18px;border-radius:999px;font-size:14.5px;color:var(--ks-ink-2)}
.ks-seg span.on{background:var(--ks-mint);color:var(--ks-ink);box-shadow:var(--ks-e1);font-weight:600}
.ks-ul{display:flex;gap:34px;font-size:15px;color:var(--ks-ink-2);position:relative;padding-bottom:12px}
.ks-ul:after{content:"";position:absolute;left:0;right:0;bottom:0;height:5px;border-radius:5px;background:var(--ks-surface-2);box-shadow:var(--ks-in)}
.ks-ul b{color:var(--ks-ink);font-weight:600;position:relative}
.ks-ul b:after{content:"";position:absolute;left:-14px;right:-14px;bottom:-12px;height:5px;border-radius:5px;background:var(--ks-mint-2);z-index:1}
.ks-al{display:flex;align-items:center;gap:10px;height:46px;padding:0 18px;border-radius:999px;box-shadow:var(--ks-e1);font-size:15px;margin-bottom:12px}
.ks-card{position:relative;background:var(--ks-surface);border-radius:var(--ks-r-card);box-shadow:var(--ks-e3);padding:18px 20px;display:flex;gap:14px}
.ks-el{width:130px;height:44px;border-radius:16px;background:var(--ks-surface);display:flex;align-items:flex-end;padding:0 12px 8px;font-size:13px}
.ks-sp{background:var(--ks-surface);border-radius:12px;box-shadow:var(--ks-e1)}
'''

SW = [('Primarna', '#A6E3CB', 'mint · dugmad, izabrano'), ('Površina', '#FBFAF7', 'kartice, listovi'), ('Pozadina', '#F1EFEA', 'strana'), ('Ivica', '#E2DED6', 'linije, tabele'),
      ('Tekst', '#2A2925', 'naslovi, tekst'), ('Akcent', '#1E5C46', 'linkovi, ikone na mint')]
TYPE = [('Naslov strane', 64, 600, '64 / 1.0 · −3,5 %'), ('Naslov ekrana', 48, 600, '48 / 1.05'), ('Naslov kartice', 24, 600, '24 / 1.2'), ('Tekst', 17, 400, '17 / 1.5'), ('Mali tekst', 14, 400, '14 / 1.45'), ('MERE · MONO', 13, 600, 'IBM Plex Mono 13')]
ICON = lambda d: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">%s</svg>' % d

def body():
    sw = ''.join('<div class="ks-sw"><div class="ks-blob" style="background: %s"></div><strong style="font-weight: 500">%s</strong><span class="ks-sub">%s</span><span class="ks-sub" style="font-size: 11px">%s</span></div>' % (c, n, c, d) for n, c, d in SW)
    sw += '<div class="ks-sw"><div class="ks-blob" style="background: var(--ks-surface); box-shadow: var(--ks-e1), var(--ks-ring)"></div><strong style="font-weight: 500">Fokus</strong><span class="ks-sub">mint sjaj 3 px</span></div>'
    ty = ''.join('<div><span style="font-size: %dpx; font-weight: %d; letter-spacing: %s; %s">%s</span><span class="ks-sub">%s</span></div>' % (sz, w, '-0.03em' if sz > 30 else '0', "font-family: 'IBM Plex Mono', monospace" if 'MONO' in n else '', n, d) for n, sz, w, d in TYPE)
    sp = ''.join('<div style="display: flex; flex-direction: column; align-items: center; gap: 6px"><div class="ks-sp" style="width: %dpx; height: %dpx"></div><span class="ks-sub">%d</span></div>' % (v, v, v) for v in (4, 8, 12, 16, 24, 32, 48))
    rad = ''.join('<div style="display: flex; flex-direction: column; align-items: center; gap: 6px"><div style="width: 70px; height: 70px; background: var(--ks-surface); box-shadow: var(--ks-e1); border-radius: %s"></div><span class="ks-sub">%s</span></div>' % (r, t) for r, t in (('14px', '14 · polja u tabeli'), ('26px', '26 · kartice'), ('999px', 'pilula · kontrole')))
    el = ''.join('<div class="ks-el" style="box-shadow: var(--ks-e%d); width: 96px; height: 72px">Nivo %d</div>' % (i, i) for i in (1, 2, 3))
    return '''<div class="ks">
<h1>Kroj — meki stil</h1>
<div class="ks-grid">
  <section><h2>Boje</h2><div class="ks-row">''' + sw + '''</div></section>
  <section><h2>Tipografija <span class="ks-sub">IBM Plex Sans · Plex Mono za mere</span></h2><div class="ks-type">''' + ty + '''</div></section>
  <section><h2>Razmaci</h2><div class="ks-row" style="align-items: flex-end">''' + sp + '''</div></section>
  <section style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px"><div><h2>Zaobljenje</h2><div class="ks-row">''' + rad + '''</div></div><div><h2>Visina (senke)</h2><div style="display: flex; gap: 16px; padding-top: 6px">''' + el + '''</div><p class="ks-sub" style="margin: 8px 0 0">1 dugmad, čipovi · 2 kartice · 3 listovi aplikacije, dijalozi</p></div></section>
  <section><h2>Dugmad</h2><div class="ks-row" style="align-items: flex-end"><div><div class="ks-sub" style="margin-bottom: 6px">Osnovno</div><button class="ks-btn" type="button">Napravi kuhinju</button></div><div><div class="ks-sub" style="margin-bottom: 6px">Pređen mišem</div><button class="ks-btn hov" type="button">Napravi kuhinju</button></div><div><div class="ks-sub" style="margin-bottom: 6px">Sporedno</div><button class="ks-btn sec" type="button">Otkaži</button></div><div><div class="ks-sub" style="margin-bottom: 6px">Isključeno</div><button class="ks-btn" type="button" disabled>Sačuvaj</button></div></div></section>
  <section><h2>Polja</h2><div style="display: flex; flex-direction: column; gap: 14px; max-width: 460px"><div class="ks-in">Pretraži elemente<span style="flex: 1"></span>''' + ICON('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>') + '''</div><div class="ks-in f"><span style="font-family: 'IBM Plex Mono', monospace">3200</span><span style="flex: 1"></span><span class="ks-sub">mm · zid A</span></div></div></section>
  <section><h2>Čipovi</h2><div class="ks-row" style="gap: 10px"><span class="ks-chip">''' + ICON('<path d="M4 6h16M7 12h10M10 18h4"/>') + '''Filter</span><span class="ks-chip on">''' + ICON('<path d="M5 12l5 5L20 7"/>') + '''Hrast</span><span class="ks-chip">Bela mat</span><span class="ks-chip off">Nema u katalogu</span></div></section>
  <section><h2>Kartice prikaza</h2><div style="display: flex; flex-direction: column; gap: 18px"><div class="ks-seg"><span class="on">2D</span><span>3D</span><span>Nacrti</span></div><div class="ks-ul"><b>Zid A</b><span>Zid B</span><span>Odozgo</span><span>Radne ploče</span></div></div></section>
  <section><h2>Poruke</h2><div class="ks-al" style="background: var(--ks-ok)">''' + ICON('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>') + '''Sačuvano · nalog poslat pilani</div><div class="ks-al" style="background: var(--ks-warn)">''' + ICON('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>') + '''Krilo udara u frižider — proveri D6</div><div class="ks-al" style="background: var(--ks-err)">''' + ICON('<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>') + '''Nema cene u cenovniku: kant 2 mm U961</div></section>
  <section><h2>Kartica</h2><div class="ks-card"><div style="flex: 1; display: flex; flex-direction: column; gap: 6px"><strong style="font-size: 20px; font-weight: 600">Petrović Marko</strong><span style="font-size: 14px; color: var(--ks-ink-2)">Kuhinja ugaona L · 320 × 240</span><div style="height: 8px; border-radius: 8px; background: var(--ks-surface-2); box-shadow: var(--ks-in); margin-top: 6px"><div style="width: 59%; height: 100%; border-radius: 8px; background: var(--ks-mint-2)"></div></div><span class="ks-sub">59 % · pre 2 h</span></div><img src="assets/site/web/3d-hero.webp" alt="" style="width: 120px; height: 90px; object-fit: cover; border-radius: 18px; box-shadow: var(--ks-in)"></div></section>
</div>
<p class="ks-sub" style="margin: 36px 0 0; font-size: 13px">Pravila: bez tvrdih crnih okvira; kontrole su pilule, kartice 26 px; izabrano = mint + nivo 1; tekst na mint je tamni (#2A2925), nikad beli; fokus = mint sjaj; mere i šifre u Plex Mono. Tokeni: design/src/stil/soft.css.</p>
</div>'''

def page():
    head = K.HEAD.replace('<title>Prostor — 2D editor</title>', '<title>Kroj — meki stil (styleguide)</title>').replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F1EFEA}')
    return head + CSS + '</style>\n</helmet>\n' + body() + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":1500}}\'>\nclass Component extends DCLogic { renderVals() { return {}; } }\n</script>\n</body>\n</html>\n'

if __name__ == '__main__':
    open(R + 'design/StilMeko.dc.html', 'w').write(page()); print('ok')
