"""Home page v2 (user 2026-12-15): one page only, full-screen screens (100 % height, scroll snaps screen by screen, content
eases in as it scrolls into view), each split 50 / 50 — explanation left, the app right (as today); Prijava / Registracija
(or the profile when signed in) always in the header; mobile: text on top, app below, still one screen each.
Less text: the „Šta Kroj radi ispod haube“ lists keep only their titles, the 7-step strip under the hero goes, no
Inspiracija / Za stolare links (the site is this page only).
Base = design/Pocetna.dc.html at commit 230db20.  python3 design/src/pocetna/v2.py → Pocetna, PocetnaPrijavljen, PocetnaMobil."""
import os, re, subprocess
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
BASE = subprocess.run(['git', '-C', R, 'show', '230db20:design/Pocetna.dc.html'], capture_output=True, text=True, check=True).stdout

def P(s, a, b, n=1):
    assert s.count(a) == n, (a[:90], s.count(a)); return s.replace(a, b)

CSS = r'''
/* ---- v2: one screen per step ---- */
html,body{height:100%;overflow:hidden}
.s-page{height:100vh;overflow-y:auto;scroll-snap-type:y mandatory;scroll-padding-top:var(--hh);scroll-behavior:smooth;--hh:64px}
.s-ruler{display:none}
.s-hdr{position:sticky;top:0;z-index:30;height:var(--hh);background:rgba(250,248,244,0.94);border-bottom:1.5px solid #1C1B19;backdrop-filter:blur(8px)}
.s-hdr-in{height:100%;max-width:1440px;margin:0 auto;padding:0 28px;display:flex;align-items:center;gap:16px}
.s-prog{position:absolute;left:0;bottom:-1.5px;height:3px;background:#2E6B4E;transition:width .35s ease}
.s-acc{display:flex;align-items:center;gap:6px;flex:none}
.b-reg{display:inline-flex;align-items:center;height:40px;padding:0 16px;border-radius:8px;background:#2E6B4E;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14.5px;white-space:nowrap}
.b-reg:hover{background:#1D4632;color:#FFFFFF}
.s-me{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 10px 0 4px;border-radius:999px;border:1px solid #DDD8CE;background:#FFFFFF;color:#1C1B19;text-decoration:none;font-size:14px;font-weight:500}
.s-me:hover{background:#F3F1EC;color:#1C1B19}
.s-ava{width:32px;height:32px;border-radius:50%;background:#1D4632;color:#FFFFFF;font:600 12.5px 'IBM Plex Mono',monospace;display:inline-flex;align-items:center;justify-content:center}
.s-sec,.s-hero,.s-last{height:calc(100vh - var(--hh));scroll-snap-align:start;scroll-snap-stop:always;padding:0;overflow:hidden;display:flex;flex-direction:column;justify-content:center}
.s-sec>.s-wrap,.s-hero>.s-wrap{width:100%;max-width:1440px;padding:0 56px;height:100%;display:flex;flex-direction:column;justify-content:center;padding-top:24px;padding-bottom:28px}
.s-head{margin-bottom:18px}
.s-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px;align-items:center;flex:1;min-height:0}
.s-left{position:static;gap:16px;max-width:560px}
.s-h2{font-size:clamp(34px,4.2vw,58px)}
.s-lead{font-size:clamp(16px,1.35vw,20px)}
.s-notes-h{display:none}
.s-notes{flex-direction:row;flex-wrap:wrap;gap:8px;margin-top:4px}
.s-notes li{font-size:14px;gap:6px;align-items:center;background:#FFFFFF;border:1px solid #DDD8CE;border-radius:999px;padding:4px 12px 4px 4px}
.s-notes strong{font-size:14px;font-weight:500}
.s-nd{display:none}
.s-call{width:22px;height:22px;font-size:11px}
.s-sheet{max-height:100%;min-height:0;overflow:hidden}
.s-draw{min-height:0;flex:1;overflow:auto;padding:10px 12px;align-items:safe center}
.s-draw>div,.s-draw>div>div{max-height:100%}
.s-draw svg{max-height:calc(100vh - var(--hh) - 300px);width:100%}
.s-draw img{max-height:calc(100vh - var(--hh) - 220px)}
.s-cue{align-self:center;margin-top:18px;display:flex;flex-direction:column;align-items:center;gap:4px;font:500 12.5px 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:#5F5A52;text-decoration:none}
.s-cue span{font-size:18px;animation:s-bob 1.6s ease-in-out infinite}
@keyframes s-bob{50%{transform:translateY(5px)}}
@keyframes s-rise{from{opacity:0;transform:translateY(36px)}to{opacity:1;transform:none}}
@supports (animation-timeline: view()){
  .s-left,.s-sheet,.s-fin{animation:s-rise linear both;animation-timeline:view();animation-range:entry 5% cover 35%}
  .s-sheet{animation-range:entry 15% cover 40%}
}
@media (prefers-reduced-motion: reduce){.s-left,.s-sheet,.s-fin{animation:none}.s-page{scroll-behavior:auto}.s-cue span{animation:none}}
.s-last>.s-wrap{height:100%;display:flex;flex-direction:column;justify-content:center;gap:20px;padding-top:24px;padding-bottom:0}
.s-steps{display:flex;align-items:center;justify-content:center;gap:0;flex:1;min-width:0}
/* ---- tablet / phone ---- */
@media (max-width: 1180px){.s-steps{display:none}.s-acc{margin-left:auto}}
@media (max-width: 760px){
  .s-page{--hh:56px}
  .s-hdr-in{padding:0 14px;gap:8px}
  .s-logo-t{display:none}
  .k-nav{font-size:14px;padding:8px}
  .b-reg{height:36px;padding:0 12px;font-size:14px}
  .s-me-n{display:none}
  .s-sec>.s-wrap,.s-hero>.s-wrap{padding:14px 16px 16px}
  .s-head{margin-bottom:8px}.s-head .s-rule{display:none}
  .s-grid{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);gap:14px}
  .s-left{gap:8px}
  .s-h2,.s-hero h1{font-size:30px !important;line-height:1.05 !important}
  .s-lead,.s-hero p{font-size:15px !important;line-height:1.4 !important}
  .s-cta,.s-hero .b-pri.lg{height:42px;font-size:15px;padding:0 16px}
  .s-hero .b-out{display:none}
  .s-notes{display:none}
  .s-sheet{box-shadow:4px 4px 0 rgba(31,43,36,0.08);min-height:0;height:100%}
  .s-sheet-top{padding:7px 10px}.s-try-t{font-size:13px}
  .s-ctrls{flex-wrap:nowrap;overflow-x:auto;padding:8px 10px;gap:10px}
  .s-titleblock{display:none}
  .s-draw svg{max-height:calc(100svh - var(--hh) - 330px)}
  .s-draw img{max-height:calc(100svh - var(--hh) - 300px)}
  .s-fin{padding:22px 18px !important;grid-template-columns:minmax(0,1fr) !important}
  .s-fin h2{font-size:30px !important}.s-fin dl{display:none !important}
  .s-biz{grid-template-columns:minmax(0,1fr) !important;gap:12px !important;padding:16px !important}
  .s-rows{display:none}
  .s-biz h2{font-size:20px !important}.s-biz p{display:none}
  .s-foot{display:none}
}
'''

HEADER = '''<header class="s-hdr">
  <div class="s-hdr-in">
    <a href="#vrh" aria-label="Kroj — na vrh" style="display: flex; align-items: center; gap: 9px; color: #1C1B19; text-decoration: none; flex: none">
      LOGO
      <span class="s-logo-t" style="font-weight: 700; font-size: 19px">Kroj</span>
    </a>
    <nav aria-label="Koraci na stranici" class="s-steps">
      <sc-for list="{{toc}}" as="s" hint-placeholder-count="6">
        <sc-if value="{{s.sep}}" hint-placeholder-val="{{ false }}"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" style="flex: none; margin: 0 1px"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="#A59D90" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg></sc-if>
        <a href="{{s.href}}" class="k-step" aria-current="{{s.cur}}" onClick="{{s.go}}"><span class="n">{{s.n}}</span>{{s.t}}</a>
      </sc-for>
    </nav>
    <div class="s-acc">
      <sc-if value="{{signedOut}}" hint-placeholder-val="{{ true }}"><a class="k-nav" href="Prijava.dc.html">Prijava</a><a class="b-reg" href="Prijava.dc.html#registracija">Registracija</a></sc-if>
      <sc-if value="{{signedIn}}" hint-placeholder-val="{{ false }}"><a class="k-nav" href="MojeKuhinje.dc.html">Moje kuhinje</a><a class="s-me" href="MojeKuhinje.dc.html" aria-label="Profil: Marija Petrović"><span class="s-ava" aria-hidden="true">MP</span><span class="s-me-n">Marija</span></a></sc-if>
    </div>
  </div>
  <span class="s-prog" aria-hidden="true" style="{{progStyle}}"></span>
</header>'''

def build(init):
    s = BASE
    SOFT = open(R + 'design/src/stil/soft.css').read() + open(R + 'design/src/stil/pocetna_skin.css').read()
    s = s.replace('</style>\n</helmet>', CSS + SOFT + '</style>\n</helmet>', 1)
    # header
    a = s.index('<header style="position: sticky; top: 0;'); b = s.index('</header>', a) + len('</header>')
    old = s[a:b]
    logo = re.search(r'<svg width="28" height="28".*?</svg>', old, re.S).group(0)
    s = s[:a] + HEADER.replace('LOGO', logo) + s[b:]
    s = P(s, '<div class="s-page">', '<div class="s-page" id="s-page" onScroll="{{onPageScroll}}">')
    # hero: one screen, 50/50, no 7-step strip, scroll cue
    s = P(s, '<section aria-labelledby="hero-h" style="padding: 64px 0 40px">\n  <div class="s-wrap" style="display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 48px; align-items: center">',
          '<section id="vrh" aria-labelledby="hero-h" class="s-hero">\n  <div class="s-wrap"><div class="s-grid">')
    s = P(s, '<h1 id="hero-h" style="margin: 0; font-size: 76px;', '<h1 id="hero-h" style="margin: 0; font-size: clamp(40px, 5.4vw, 76px);')
    a = s.index('  <div class="s-wrap" style="margin-top: 48px">'); b = s.index('</section>', a)
    s = s[:a] + '  <a href="#prostor" class="s-cue">Skroluj — 7 koraka<span aria-hidden="true">↓</span></a>\n  </div>\n' + s[b:]
    s = P(s, '<div style="display: flex; flex-direction: column; gap: 22px">\n      <span style="font: 600 13px', '<div class="s-left" style="gap: 22px">\n      <span style="font: 600 13px')
    s = P(s, '<div class="s-draw" style="min-height: 380px; padding: 0">', '<div class="s-draw" style="padding: 0">')
    # final screen = fin + za stolare + footer
    s = P(s, '<section aria-labelledby="fin-h" style="padding: 40px 0 72px">\n  <div class="s-wrap">', '<section id="kraj" class="s-last" aria-label="Kraj">\n<div class="s-wrap">\n<div aria-labelledby="fin-h">')
    s = P(s, '<div style="border: 1.5px solid #1C1B19; border-radius: 4px; background: #1F2B24; color: #F3F1EC; padding: 44px 48px;', '<div class="s-fin" style="border: 1.5px solid #1C1B19; border-radius: 4px; background: #1F2B24; color: #F3F1EC; padding: 44px 48px;')
    a = s.index('<section aria-labelledby="biz-h"'); s = s[:s.rindex('</section>', 0, a)] + s[s.rindex('</section>', 0, a) + len('</section>'):]
    s = P(s, '<section aria-labelledby="biz-h" style="border-top: 1.5px solid #1C1B19; background: #FFFFFF">\n  <div class="s-wrap" style="padding-top: 48px; padding-bottom: 48px; display: grid;',
          '<div aria-labelledby="biz-h" style="background: #FFFFFF; border: 1.5px solid #1C1B19; border-radius: 4px">\n  <div class="s-biz" style="padding: 24px 32px; display: grid;')
    a = s.index('<div aria-labelledby="biz-h"'); b = s.index('</section>', a); s = s[:b] + '</div>' + s[b + len('</section>'):]
    s = P(s, '<footer style="border-top: 1px solid #E4DFD5; background: #F3F1EC">\n  <div class="s-wrap" style="padding-top: 28px; padding-bottom: 28px;', '<footer class="s-foot">\n  <div style="padding-top: 4px;')
    s = P(s, '<a href="Inspiracija.dc.html">Inspiracija</a><a href="Radionice.dc.html">Radionice</a><a href="ZaStolare.dc.html#cene">Cene</a><a href="#">Uslovi</a>', '<a href="#">Uslovi</a>')
    s = P(s, '</footer>\n</div>\n</x-dc>', '</footer>\n</div>\n</section>\n</div>\n</x-dc>')
    s = P(s, '<a href="Inspiracija.dc.html" class="b-out" style="background: transparent; color: #FFFFFF; border-color: #5F6F66">Pogledaj tuđe kuhinje</a>', '<a href="Prijava.dc.html#registracija" class="b-out" style="background: transparent; color: #FFFFFF; border-color: #5F6F66">Registruj se</a>')
    s = P(s, '<a href="ZaStolare.dc.html" class="b-pri lg" style="background: #6B4A33">Probaj 30 dana besplatno</a>', '<a href="Prijava.dc.html#registracija" class="b-pri lg" style="background: #6B4A33">Probaj 30 dana besplatno</a>')
    # logic: track the screen in view, progress bar, account state
    s = P(s, "this.state = { shape: 'L',", "this.state = { signedIn: INIT.signedIn, shape: 'L',")
    s = s.replace("sec: 'prostor',", "sec: 'vrh',", 1)
    s = P(s, '      toc: SEC.map(', '''      signedIn: !!s.signedIn, signedOut: !s.signedIn,
      progStyle: 'width: ' + Math.round(100 * (Math.max(0, ['vrh'].concat(SEC.map(function (x) { return x[0]; })).concat(['kraj']).indexOf(s.sec))) / 8) + '%',
      onPageScroll: function (e) { var el = e.currentTarget, ids = ['vrh'].concat(SEC.map(function (x) { return x[0]; })).concat(['kraj']); var i = Math.max(0, Math.min(ids.length - 1, Math.round(el.scrollTop / Math.max(1, el.clientHeight - 64)))); if (ids[i] !== self.state.sec) self.setState({ sec: ids[i] }); },
      toc: SEC.map(''')
    s = P(s, 'class Component extends DCLogic {', 'var INIT = %s;\nclass Component extends DCLogic {' % init)
    if '"start"' in init:
        s = P(s, '  renderVals() {', "  renderVals() {\n    if (INIT.start && !this._jumped) { this._jumped = true; setTimeout(function () { var p = document.getElementById('s-page'), t = document.getElementById(INIT.start); if (p && t) { p.style.scrollBehavior = 'auto'; p.scrollTop = t.offsetTop - 64; p.style.scrollBehavior = ''; } }, 600); }", 1)
    assert 'var self' in s.split('renderVals() {', 1)[1][:3000], 'self not defined'
    return s

if __name__ == '__main__':
    for name, init, w, h, title in [('Pocetna', '{"signedIn": false}', 1440, 900, None),
                                     ('PocetnaPrijavljen', '{"signedIn": true, "start": "prikaz-3d"}', 1440, 900, 'Prijavljen, korak 3D'),
                                     ('PocetnaMobil', '{"signedIn": false}', 390, 844, 'Telefon'),
                                     ('PocetnaMobilElementi', '{"signedIn": false, "start": "elementi"}', 390, 844, 'Telefon, korak Elementi')]:
        s = build(init)
        s = re.sub(r'data-props=\'\{"\$preview":\{"width":\d+,"height":\d+\}\}\'', 'data-props=\'{"$preview":{"width":%d,"height":%d}}\'' % (w, h), s)
        if title: s = s.replace('<title>', '<title>' + title + ' · ', 1)
        open(R + 'design/%s.dc.html' % name, 'w').write(s)
    print('ok')
