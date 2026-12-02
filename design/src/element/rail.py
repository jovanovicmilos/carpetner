"""Elementi: unit list + actions in the left rail (user 2026-12-02, docs/CLAUDE_DESIGN_REQUESTS.md).
python3 design/src/element/rail.py → patches design/Element.dc.html (Petrović, 12 units) and writes design/ElementMnogo.dc.html (25 units)."""
import os, sys, re
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
sys.path.insert(0, R + 'design/src/icons'); import icons as I

def rail(groups, cur, extra_note=''):
    h = ['<nav aria-label="Elementi projekta" class="r-rail" style="padding: 8px 0 10px">',
         '  <div class="e-list" role="list" aria-label="Elementi">']
    for g, units in groups:
        h.append('    <span class="e-grp" aria-hidden="true">%s</span>' % g)
        for u, ok in units:
            cls = 'r-ib e-u' + (' e-ok' if ok else '')
            cur_a = ' aria-current="true"' if u == cur else ''
            tip = u + ' — ' + ('konstrukcija potvrđena' if ok else 'čeka potvrdu konstrukcije')
            h.append('    <button type="button" role="listitem" class="%s"%s aria-label="%s" data-tip="%s">%s%s</button>' % (cls, cur_a, tip, tip, u, '<span class="e-chk" aria-hidden="true">✓</span>' if ok else ''))
    h.append('  </div>')
    h.append('  <span class="r-sep"></span>')
    h.append('  <a href="Konfigurator.dc.html" class="r-ib" aria-label="Otvori u konfiguratoru" data-tip="Otvori u konfiguratoru">%s</a>' % I.svg('konfigurator'))
    h.append('  <button type="button" class="r-ib" aria-label="Sačuvaj kao šablon" data-tip="Sačuvaj kao šablon" onClick="{{openTpl}}">%s</button>' % I.svg('sacuvaj'))
    h.append('</nav>')
    return '\n'.join(h)

CSS = '''.e-list{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;align-items:center;gap:4px;width:100%;padding:2px 0 8px;scrollbar-width:thin;-webkit-mask-image:linear-gradient(#000 calc(100% - 28px),transparent);mask-image:linear-gradient(#000 calc(100% - 28px),transparent)}
.e-grp{font:600 9.5px 'IBM Plex Sans',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#8A8378;margin:6px 0 2px}
.e-u{font:600 12.5px 'IBM Plex Mono',monospace;color:#1C1B19;border:1px solid #DDD8CE}
.e-ok{background:#E2EFE6;border-color:#B9D8BF;color:#1D4632}
.e-u[aria-current="true"]{background:#1F2B24;border-color:#1F2B24;color:#FFFFFF}
.e-chk{position:absolute;right:-3px;top:-3px;width:14px;height:14px;border-radius:50%;background:#2E6B4E;color:#FFFFFF;font:700 9px/14px 'IBM Plex Sans',sans-serif;text-align:center}
a.r-ib{text-decoration:none}
'''
PETROVIC = [('Donji', [('D1', 1), ('D2', 0), ('D3', 1), ('D4', 1), ('F', 1), ('D5', 0), ('D6', 0)]), ('Visoki', [('V1', 0)]), ('Gornji', [('G1', 1), ('G2', 1), ('G3', 0), ('G4', 0)])]
MANY = [('Donji', [('D%d' % i, i % 3 != 0) for i in range(1, 13)]), ('Visoki', [('V1', 1), ('V2', 0), ('V3', 0)]), ('Gornji', [('G%d' % i, i % 2 == 1) for i in range(1, 11)])]

def build(src_html, groups, cur):
    s = src_html
    i = s.index('<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 24px; background: #FFFFFF; border-bottom: 1px solid #DDD8CE">')
    j = s.index('<div class="k-body"', i)
    s = s[:i] + s[j:]
    a = '<div class="k-body" style="display: flex; flex: 1; min-height: 0">\n'
    assert s.count(a) == 1
    s = s.replace(a, a + rail(groups, cur) + '\n')
    nac = open(R + 'design/Nacrti.dc.html').read(); c0 = nac.index('.r-rail{'); c1 = nac.index('</style>', c0)
    if '.r-rail{' not in s: s = s.replace('</style>', nac[c0:c1] + CSS + '</style>', 1)
    return s

if __name__ == '__main__':
    p = R + 'design/Element.dc.html'; src = open(p).read()
    if 'class="r-rail"' in src: print('already patched'); sys.exit()
    open(p, 'w').write(build(src, PETROVIC, 'D2'))
    open(R + 'design/ElementMnogo.dc.html', 'w').write(build(src, MANY, 'D7').replace('<title>', '<title>25 elemenata · ', 1))
    print('ok')
