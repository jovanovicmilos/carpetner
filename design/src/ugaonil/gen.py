"""Ugaoni L element („Г“, corner-l) — Claude Code request 2026-12-04 (docs/CLAUDE_DESIGN_REQUESTS.md, docs/KONSTRUKCIJA.md
„Ugaoni L element“). One board UgaoniL with every place it shows: Biblioteka card, 2D plan, wall views A / B, 3D closed and open,
Element page (interactive: Krak A / B, Dubina, Visina, Fahovi, Strana šarki → parts, front drawing, errors), Krojna lista rows,
Brzi start choice, error states. Example: Kuhinja Petrović with D1 = L 900 × 900.
python3 design/src/ugaonil/gen.py → design/UgaoniL.dc.html"""
import os, sys, math
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
sys.path.insert(0, R + 'design/src/katalog'); import gen as K

INK, CARC, FRONT, WALL = '#1C1B19', '#EADBC4', '#D1CDCA', '#5F5A52'

def icon_l(sz=64, doors=True):
    # top view: L carcass in a 0..100 box, inner corner top-left = wall corner
    s = '<svg width="%d" height="%d" viewBox="-6 -6 112 112" aria-hidden="true">' % (sz, sz)
    s += '<path d="M-4 -4H104M-4 -4V104" stroke="%s" stroke-width="5" fill="none"/>' % WALL
    s += '<path d="M0 0H100V62H62V100H0Z" fill="%s" stroke="%s" stroke-width="2.5" stroke-linejoin="round"/>' % (CARC, INK)
    if doors:
        s += '<path d="M64 62H100" stroke="#2E6B4E" stroke-width="5"/><path d="M62 64V100" stroke="#2E6B4E" stroke-width="5"/>'
        s += '<path d="M100 62A36 36 0 0 1 64 98" fill="none" stroke="#2E6B4E" stroke-width="1.8" stroke-dasharray="4 3"/>'
        s += '<circle cx="62" cy="62" r="4" fill="#FFFFFF" stroke="#2E6B4E" stroke-width="2"/>'
    return s + '</svg>'

def icon_blind(sz=64):
    s = '<svg width="%d" height="%d" viewBox="-6 -6 112 112" aria-hidden="true">' % (sz, sz)
    s += '<path d="M-4 -4H104M-4 -4V104" stroke="%s" stroke-width="5" fill="none"/>' % WALL
    s += '<path d="M0 0H100V62H0Z" fill="%s" stroke="%s" stroke-width="2.5"/><path d="M0 62V100H62V62" fill="none" stroke="%s" stroke-width="2" stroke-dasharray="5 4"/>' % (CARC, INK, INK)
    s += '<path d="M44 62H100" stroke="#2E6B4E" stroke-width="5"/><path d="M0 62H40" stroke="%s" stroke-width="5"/>' % '#BDB6AA'
    return s + '</svg>'

def card(title, w, svg, on=False, note=''):
    bd = '#2E6B4E' if on else '#DDD8CE'
    ring = '; box-shadow: 0 0 0 3px rgba(46,107,78,0.25)' if on else ''
    return ('<div style="width: 112px; min-height: 120px; border: 1px solid %s; border-radius: 8px; background: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 3px; padding: 8px 4px 7px; box-sizing: border-box%s">%s'
            '<span style="font-size: 12px; text-align: center; line-height: 1.2">%s</span><span style="font: 11px \'IBM Plex Mono\', monospace; color: #5F5A52">%s</span>%s</div>') % (bd, ring, svg, title, w, note)

# ---------- 2D plan ----------
def plan():
    S = 0.36; ox, oy = 70, 86
    P = lambda x, y: '%.1f,%.1f' % (ox + x * S, oy + y * S)
    th = 120
    s = '<svg viewBox="0 0 620 560" width="560" height="506" role="img" aria-label="Tlocrt: ugaoni L element D1 u uglu zidova A i B" style="font-family: \'IBM Plex Mono\', monospace">'
    s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#4A4540"/>' % (ox - th * S, oy - th * S, 1300 * S + th * S, th * S)
    s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#4A4540"/>' % (ox - th * S, oy - th * S, th * S, 1200 * S + th * S)
    s += '<text x="%.1f" y="%.1f" font-size="11" fill="#FFFFFF" font-weight="600">ZID A</text>' % (ox + 1000 * S, oy - 14)
    s += '<text x="%.1f" y="%.1f" font-size="11" fill="#FFFFFF" font-weight="600" transform="rotate(-90 %.1f %.1f)">ZID B</text>' % (ox - 18, oy + 1100 * S, ox - 18, oy + 1100 * S)
    s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#F3EEE4"/>' % (ox, oy, 1300 * S, 1200 * S)
    # worktop hint + neighbours
    s += '<polygon points="%s %s %s %s" fill="#FBF8F2" stroke="#BDB6AA" stroke-dasharray="4 3"/>' % (P(900, 0), P(1300, 0), P(1300, 560), P(900, 560))
    s += '<text x="%.1f" y="%.1f" font-size="9" fill="#8A8378" text-anchor="middle">D2</text>' % (ox + 1100 * S, oy + 300 * S)
    s += '<polygon points="%s %s %s %s" fill="#FBF8F2" stroke="#BDB6AA" stroke-dasharray="4 3"/>' % (P(0, 900), P(560, 900), P(560, 1200), P(0, 1200))
    s += '<text x="%.1f" y="%.1f" font-size="9" fill="#8A8378" text-anchor="middle">D6</text>' % (ox + 280 * S, oy + 1060 * S)
    # L carcass
    s += '<polygon points="%s %s %s %s %s %s" fill="#FFFFFF" stroke="#2E6B4E" stroke-width="2"/>' % (P(0, 0), P(900, 0), P(900, 560), P(560, 560), P(560, 900), P(0, 900))
    s += '<polyline points="%s %s %s" fill="none" stroke="#BDB6AA" stroke-dasharray="3 3"/>' % (P(900, 540), P(540, 540), P(540, 900))
    # doors: door1 on arm A front (x 563..900), door2 on arm B front (y 581..900)
    s += '<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="4"/>' % (*P(563, 566).split(','), *P(900, 566).split(','), INK)
    s += '<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="4"/>' % (*P(566, 581).split(','), *P(566, 900).split(','), INK)
    # fold symbol: door1 swings around (900,566), door2 folded onto it
    r = 337 * S
    hx, hy = ox + 900 * S, oy + 566 * S
    s += '<path d="M%.1f %.1f A%.1f %.1f 0 0 1 %.1f %.1f" fill="none" stroke="#2E6B4E" stroke-width="1.4" stroke-dasharray="5 4"/>' % (hx - r, hy, r, r, hx, hy + r)
    s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#2E6B4E" stroke-width="2.5" stroke-dasharray="6 3"/>' % (hx, hy, hx, hy + r)
    s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#2E6B4E" stroke-width="2.5" stroke-dasharray="6 3"/>' % (hx - 9, hy + r, hx - 9, hy + r - 319 * S)
    s += '<circle cx="%.1f" cy="%.1f" r="4" fill="#FFFFFF" stroke="#2E6B4E" stroke-width="1.8"/>' % (ox + 565 * S, oy + 568 * S)
    s += '<text x="%.1f" y="%.1f" font-size="9.5" fill="#2E6B4E">krilo na krilo</text>' % (hx + 6, hy + r - 30)
    s += '<text x="%.1f" y="%.1f" font-size="12" font-weight="700" fill="%s" text-anchor="middle">D1</text>' % (ox + 280 * S, oy + 280 * S, INK)
    s += '<text x="%.1f" y="%.1f" font-size="9" fill="#5F5A52" text-anchor="middle">UGAONI L</text>' % (ox + 280 * S, oy + 280 * S + 13)
    # dimension chains
    y0 = oy + 1200 * S + 34
    s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s"/>' % (ox, oy - 52, ox + 900 * S, oy - 52, INK)
    for x in (0, 900):
        s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s"/>' % (ox + x * S, oy - 58, ox + x * S, oy - 46, INK)
    s += '<text x="%.1f" y="%.1f" font-size="11" font-weight="600" text-anchor="middle">krak A 900</text>' % (ox + 450 * S, oy - 58)
    xb = ox + 1300 * S + 26
    s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s"/>' % (xb, oy, xb, oy + 900 * S, INK)
    for y in (0, 900):
        s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s"/>' % (xb - 6, oy + y * S, xb + 6, oy + y * S, INK)
    s += '<text x="%.1f" y="%.1f" font-size="11" font-weight="600" text-anchor="middle" transform="rotate(-90 %.1f %.1f)">krak B 900</text>' % (xb + 14, oy + 450 * S, xb + 14, oy + 450 * S)
    s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#8A8378"/>' % (ox + 900 * S + 10, oy, ox + 900 * S + 10, oy + 560 * S)
    s += '<text x="%.1f" y="%.1f" font-size="9.5" fill="#5F5A52" transform="rotate(-90 %.1f %.1f)" text-anchor="middle">dubina 560</text>' % (ox + 900 * S + 22, oy + 280 * S, ox + 900 * S + 22, oy + 280 * S)
    return s + '</svg>'

# ---------- wall views ----------
def wall_view(which):
    S = 0.32; ox, oy = 30, 30; W, H, plinth = 900, 720, 100
    s = '<svg viewBox="0 0 360 330" width="360" height="330" role="img" aria-label="Pogled na zid %s: ugaoni L" style="font-family: \'IBM Plex Mono\', monospace">' % which
    s += '<defs><pattern id="hatch%s" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#BDB6AA" stroke-width="1.5"/></pattern></defs>' % which
    top = oy + 30 * S
    def X(x): return ox + (x if which == 'A' else W - x) * S
    s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#F7F4EE" stroke="#BDB6AA"/>' % (ox, top, W * S, (H + plinth) * S)
    s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#E8E2D8"/>' % (ox, top - 30 * S, W * S + 60, 30 * S)
    d0, d1 = (563, 900) if which == 'A' else (581, 900)
    dw = d1 - d0
    a, b = sorted((X(d0), X(d1)))
    s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s"/>' % (a, top + 2 * S, b - a, (H - 4) * S, FRONT, INK)
    hx = b - 6 if which == 'A' else a + 6
    s += '<path d="M%.1f %.1f L%.1f %.1f L%.1f %.1f" fill="none" stroke="#8A8378" stroke-dasharray="4 3"/>' % (hx, top + 2 * S, (a + b) / 2 if which == 'A' else (a + b) / 2, top + H * S / 2, hx, top + (H - 2) * S)
    sa, sb = sorted((X(0), X(560)))
    s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="url(#hatch%s)" stroke="%s"/>' % (sa, top, sb - sa, H * S, which, INK)
    fx = X(560 + 3)
    s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3"/>' % (fx, top + 2 * S, fx, top + (H - 2) * S, INK)
    s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#3A3732"/>' % (ox, top + H * S, W * S, plinth * S)
    other = 'B' if which == 'A' else 'A'
    s += '<text x="%.1f" y="%.1f" font-size="9.5" fill="%s" text-anchor="middle">krak %s</text><text x="%.1f" y="%.1f" font-size="9.5" fill="%s" text-anchor="middle">u preseku</text>' % ((sa + sb) / 2, top + H * S / 2 - 4, INK, other, (sa + sb) / 2, top + H * S / 2 + 9, INK)
    s += '<text x="%.1f" y="%.1f" font-size="10" fill="%s" text-anchor="middle">%s %d</text>' % ((a + b) / 2, top + H * S + plinth * S + 16, INK, 'krilo uz bok' if which == 'A' else 'krilo na krilo', dw)
    s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s"/><text x="%.1f" y="%.1f" font-size="11" font-weight="600" text-anchor="middle">900</text>' % (ox, top + (H + plinth) * S + 34, ox + W * S, top + (H + plinth) * S + 34, INK, ox + W * S / 2, top + (H + plinth) * S + 48)
    s += '<text x="%.1f" y="%.1f" font-size="10" fill="#5F5A52" text-anchor="%s">ugao</text>' % (X(0) + (4 if which == 'A' else -4), top - 14, 'start' if which == 'A' else 'end')
    return s + '</svg>'

# ---------- 3D (isometric) ----------
def iso(open_=False):
    c30, s30 = math.cos(math.radians(30)), math.sin(math.radians(30)); k = 0.2
    def P(x, y, z):  # x along A (right-back), y along B (left-back) from the corner, z up
        return (190 + (x - y) * c30 * k, 236 + (x + y) * s30 * k - z * k)
    def poly(pts, fill, op=1, stroke=INK):
        return '<polygon points="%s" fill="%s" fill-opacity="%s" stroke="%s" stroke-width="1" stroke-linejoin="round"/>' % (' '.join('%.1f,%.1f' % P(*p) for p in pts), fill, op, stroke)
    H, D, A, B, pl = 720, 560, 900, 900, 100
    z0 = pl; z1 = pl + H
    s = '<svg viewBox="0 0 380 440" width="300" height="347" role="img" aria-label="3D ugaoni L %s" >' % ('otvoren' if open_ else 'zatvoren')
    # walls
    s += poly([(0, 0, 0), (1100, 0, 0), (1100, 0, 1100), (0, 0, 1100)], '#F1ECE3', 1, '#D8D1C4')
    s += poly([(0, 0, 0), (0, 1100, 0), (0, 1100, 1100), (0, 0, 1100)], '#E8E2D8', 1, '#D8D1C4')
    # plinth (inner L)
    s += poly([(A - 40, D - 60, 0), (D - 60, D - 60, 0), (D - 60, D - 60, pl), (A - 40, D - 60, pl)], '#3A3732')
    s += poly([(D - 60, D - 60, 0), (D - 60, B - 40, 0), (D - 60, B - 40, pl), (D - 60, D - 60, pl)], '#2B2925')
    # carcass top (L) and sides
    s += poly([(0, 0, z1), (A, 0, z1), (A, D, z1), (D, D, z1), (D, B, z1), (0, B, z1)], CARC)
    s += poly([(A, 0, z0), (A, D, z0), (A, D, z1), (A, 0, z1)], '#D9C7A9')
    s += poly([(0, B, z0), (D, B, z0), (D, B, z1), (0, B, z1)], '#E3D3B8')
    if not open_:
        s += poly([(D + 3, D, z0 + 2), (A, D, z0 + 2), (A, D, z1 - 2), (D + 3, D, z1 - 2)], FRONT)
        s += poly([(D, D + 21, z0 + 2), (D, B, z0 + 2), (D, B, z1 - 2), (D, D + 21, z1 - 2)], '#BFBAB6')
        hx, hy = P(D + 30, D, z1 - 70)
        s += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3" stroke-linecap="round"/>' % (hx, hy, hx, hy + 14, INK)
    else:
        # inside visible
        s += poly([(D, D, z0), (A, D, z0), (A, D, z1), (D, D, z1)], '#F6EFE2', 1, '#C9B89A')
        s += poly([(D, D, z0), (D, B, z0), (D, B, z1), (D, D, z1)], '#EFE5D3', 1, '#C9B89A')
        s += poly([(D, D, z0 + 360), (A, D, z0 + 360), (A, D - 20, z0 + 360), (D, D - 20, z0 + 360)], '#D9C7A9')
        # door1 swung out 90° around (A, D): now along +y from (A,D); door2 folded back onto it
        s += poly([(A, D, z0 + 2), (A, D + 337, z0 + 2), (A, D + 337, z1 - 2), (A, D, z1 - 2)], FRONT)
        s += poly([(A - 22, D + 337, z0 + 2), (A - 22, D + 18, z0 + 2), (A - 22, D + 18, z1 - 2), (A - 22, D + 337, z1 - 2)], '#BFBAB6')
    return s + '</svg>'

# ---------- static sections ----------
def section(title, body, sub=''):
    return ('<section style="background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; min-width: 0">'
            '<div><h2 style="margin: 0; font-size: 16px">%s</h2>%s</div>%s</section>') % (title, ('<p style="margin: 3px 0 0; font-size: 13px; color: #5F5A52">%s</p>' % sub) if sub else '', body)

LIB = ('<div style="display: flex; flex-direction: column; gap: 8px"><span style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #5F5A52">Donji <span style="font: 11px \'IBM Plex Mono\', monospace; letter-spacing: 0; color: #8A8378">14</span></span>'
       '<div style="display: flex; gap: 8px; flex-wrap: wrap">' + card('Ugaoni (slepi)', '1100', icon_blind(58)) + card('Ugaoni L (Г)', '900 × 900', icon_l(58), True) + card('Donji 1 krilo', '600', '<svg width="58" height="58" viewBox="0 0 100 100" aria-hidden="true"><rect x="20" y="22" width="60" height="66" fill="#F7F4EE" stroke="#1C1B19" stroke-width="2.5"/><rect x="26" y="28" width="48" height="54" fill="#FFFFFF" stroke="#1C1B19" stroke-width="2"/></svg>') + '</div>'
       '<p style="margin: 0; font-size: 12.5px; color: #5F5A52; line-height: 1.45">Podrazumevano u biblioteci (nije u Admin → Biblioteka). Prevuci u ugao dva zida: krak A ide duž zida desno od ugla, krak B duž drugog zida. <span style="display: inline-block; margin-top: 4px; background: #FFF4D6; color: #7A5300; border-radius: 6px; padding: 4px 8px">Spušten van ugla: „Ugaoni L ide u ugao dva zida — prevuci ga do ugla.“ Element se ne dodaje.</span></p>'
       '<div style="border: 1px solid #DDD8CE; border-radius: 8px; padding: 10px; display: flex; gap: 10px; align-items: center; background: #FAF8F4">' + icon_l(72) + '<div style="font-size: 12.5px; line-height: 1.45"><strong>Ugaoni L (Г) 900 × 900</strong><br>Ceo ugao, 2 krila krilo na krilo, 1 fah.<br><span style="color: #5F5A52">Klik: u ugao izabranog zida · prevuci za tačan ugao</span></div></div></div>')

PARTS_STATIC = [('Bok', 2, '720 × 560', '1D 0,8', ''), ('Dno (L)', 1, '882 × 882', '0,8 na izrezu', 'L izrez 322 × 322'), ('Vezna letva prednja', 1, '422 × 100', '1D 0,8', 'ide kroz ugao'), ('Vezna letva prednja', 1, '322 × 100', '1D 0,8', ''),
                ('Vezna letva zadnja', 1, '882 × 100', '—', ''), ('Vezna letva zadnja', 1, '782 × 100', '—', ''), ('Fah (L)', 1, '882 × 882', '0,8 na izrezu', 'L izrez 342 × 342'), ('Poleđina', 1, '898 × 716', '—', 'HDF'), ('Poleđina', 1, '895 × 716', '—', 'HDF'),
                ('Krilo uz bok', 1, '716 × 337', '2D 2K 2', 'šarke 170°'), ('Krilo na krilo', 1, '716 × 319', '2D 2K 2', 'šarke krilo na krilo')]
LMARK = '<svg width="14" height="14" viewBox="0 0 14 14" aria-label="L komad" role="img" style="vertical-align: -2px; margin-right: 4px"><path d="M1 1H13V6H6V13H1Z" fill="#EADBC4" stroke="#1C1B19" stroke-width="1.2"/></svg>'
def krojna():
    rows = ''
    for n, q, m, k, note in PARTS_STATIC[:3] + PARTS_STATIC[6:7]:
        L = '(L)' in n
        rows += '<tr style="border-top: 1px solid #EEEAE2"><td style="padding: 7px 10px">%s%s</td><td style="padding: 7px 10px; font-family: \'IBM Plex Mono\', monospace">D1</td><td style="padding: 7px 10px; text-align: right; font-family: \'IBM Plex Mono\', monospace">%d</td><td style="padding: 7px 10px; font-family: \'IBM Plex Mono\', monospace">%s</td><td style="padding: 7px 10px; font-family: \'IBM Plex Mono\', monospace">%s</td><td style="padding: 7px 10px; color: %s">%s</td></tr>' % (LMARK if L else '', n, q, m, k, '#7A5300' if L else '#5F5A52', ('L — izrez ' + note.split('izrez ')[1]) if L else note)
    return ('<table style="width: 100%; border-collapse: collapse; font-size: 13px"><thead><tr style="text-align: left; color: #5F5A52; background: #FAF8F4"><th style="padding: 7px 10px; font-weight: 500">Deo</th><th style="padding: 7px 10px; font-weight: 500">Elementi</th><th style="padding: 7px 10px; font-weight: 500; text-align: right">Kom</th><th style="padding: 7px 10px; font-weight: 500">Mera</th><th style="padding: 7px 10px; font-weight: 500">Kant</th><th style="padding: 7px 10px; font-weight: 500">Napomena</th></tr></thead><tbody>' + rows + '</tbody></table>'
            '<p style="margin: 0; font-size: 12.5px; color: #5F5A52; line-height: 1.45">L komad = jedan red: puna mera ploče (882 × 882) i napomena „L — izrez 322 × 322“ (iz zadnjeg ugla krak = dubina). U PDF-u i Excelu ista napomena; u CSV-u za pilanu mera 882 × 882 i napomena u polju Napomena, jer program ne crta izreze. Na nalepnici mali crtež L.</p>')

BRZI = ('<div style="display: flex; flex-direction: column; gap: 8px"><span style="font-size: 13px; font-weight: 500">Ugaoni element</span>'
        '<div role="radiogroup" aria-label="Ugaoni element" style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px">'
        '<button type="button" role="radio" aria-checked="false" style="display: flex; align-items: center; gap: 10px; padding: 10px; border: 1px solid #DDD8CE; border-radius: 8px; background: #FFFFFF; font: inherit; font-size: 13.5px; text-align: left">' + icon_blind(44) + '<span>Sa slepim delom<br><span style="font-size: 12px; color: #5F5A52">1100, jedno krilo</span></span></button>'
        '<button type="button" role="radio" aria-checked="true" style="display: flex; align-items: center; gap: 10px; padding: 10px; border: 2px solid #2E6B4E; border-radius: 8px; background: #E2EFE6; font: inherit; font-size: 13.5px; text-align: left">' + icon_l(44) + '<span>Ugaoni L (Г)<br><span style="font-size: 12px; color: #1D4632">900 × 900, krilo na krilo</span></span></button>'
        '</div><p style="margin: 0; font-size: 12.5px; color: #5F5A52">Samo za L i U kuhinju (za U: oba ugla isto, može da se promeni posle na planu).</p></div>')

ERR = ('<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px">'
       '<div style="background: #FBE3D3; color: #7C2D0A; border-radius: 8px; padding: 8px 10px"><strong>Krak A 800 je kraći od 860</strong> (dubina 560 + 300): krilo bi bilo 237 mm. Povećaj krak ili smanji dubinu. <span style="opacity: .8">Upozorenje, unos nije blokiran.</span></div>'
       '<div style="background: #FBE3D3; color: #7C2D0A; border-radius: 8px; padding: 8px 10px"><strong>Ugaoni L nije u uglu.</strong> D1 stoji samo uz zid A — premesti ga u ugao ili zameni sa „Ugaoni (slepi)“. Provera ga broji kao grešku.</div>'
       '<div style="background: #FFF4D6; color: #7A5300; border-radius: 8px; padding: 8px 10px">Ugao zidova nije 90° (92°): L se crta pod pravim uglom, razliku pokriva maska / lajsna.</div></div>')

EL = '''<div style="display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 18px; align-items: start">
  <div style="display: flex; flex-direction: column; gap: 12px">
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px">
      <sc-for list="{{fields}}" as="f" hint-placeholder-count="5"><label style="display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #5F5A52">{{f.t}}<input type="text" inputMode="numeric" value="{{f.v}}" onChange="{{f.set}}" style="{{f.style}}"></label></sc-for>
    </div>
    <div style="display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #5F5A52">Krilo uz bok (šarke 170°)
      <div role="radiogroup" aria-label="Strana šarki" class="ui-tabs"><button type="button" role="radio" class="ui-tab" aria-checked="{{hingeA}}" onClick="{{setA}}">Na kraju kraka A</button><button type="button" role="radio" class="ui-tab" aria-checked="{{hingeB}}" onClick="{{setB}}">Na kraju kraka B</button></div>
    </div>
    <sc-for list="{{errs}}" as="e" hint-placeholder-count="1"><p role="alert" style="margin: 0; background: #FBE3D3; color: #7C2D0A; border-radius: 8px; padding: 8px 10px; font-size: 13px">{{e.t}}</p></sc-for>
    <div style="font-size: 13px; color: #5F5A52; line-height: 1.5">Okov: <strong style="color: #1C1B19">2 šarke 170°</strong>, <strong style="color: #1C1B19">2 šarke krilo na krilo</strong>, 1 ručka (na slobodnom krilu), <strong style="color: #1C1B19">6 nogica</strong>, tipl / konfirmat kao korpus.</div>
  </div>
  <div style="display: flex; flex-direction: column; gap: 12px; min-width: 0">
    <div style="background: #FAF8F4; border: 1px solid #EEEAE2; border-radius: 8px; padding: 10px"><svg viewBox="0 0 560 230" width="100%" role="img" aria-label="Fronte razvijene: krilo na krilo i krilo uz bok" style="font-family: 'IBM Plex Mono', monospace; display: block">
      <rect x="{{fd.x1}}" y="20" width="{{fd.w1}}" height="{{fd.h}}" fill="#D1CDCA" stroke="#1C1B19"></rect>
      <rect x="{{fd.x2}}" y="20" width="{{fd.w2}}" height="{{fd.h}}" fill="#D1CDCA" stroke="#1C1B19"></rect>
      <line x1="{{fd.fold}}" y1="10" x2="{{fd.fold}}" y2="{{fd.yb}}" stroke="#2E6B4E" stroke-width="1.5" stroke-dasharray="6 4"></line>
      <circle cx="{{fd.fold}}" cy="{{fd.k1}}" r="4" fill="#FFFFFF" stroke="#2E6B4E" stroke-width="1.6"></circle><circle cx="{{fd.fold}}" cy="{{fd.k2}}" r="4" fill="#FFFFFF" stroke="#2E6B4E" stroke-width="1.6"></circle>
      <circle cx="{{fd.hx}}" cy="{{fd.k1}}" r="4" fill="#1C1B19"></circle><circle cx="{{fd.hx}}" cy="{{fd.k2}}" r="4" fill="#1C1B19"></circle>
      <line x1="{{fd.hdx}}" y1="{{fd.hy1}}" x2="{{fd.hdx}}" y2="{{fd.hy2}}" stroke="#1C1B19" stroke-width="3" stroke-linecap="round"></line>
      <text x="{{fd.c1}}" y="{{fd.ty}}" font-size="12" font-weight="600" text-anchor="middle">{{fd.l1}}</text>
      <text x="{{fd.c2}}" y="{{fd.ty}}" font-size="12" font-weight="600" text-anchor="middle">{{fd.l2}}</text>
      <text x="{{fd.c1}}" y="{{fd.ty2}}" font-size="10" fill="#5F5A52" text-anchor="middle">{{fd.n1}}</text>
      <text x="{{fd.c2}}" y="{{fd.ty2}}" font-size="10" fill="#5F5A52" text-anchor="middle">{{fd.n2}}</text>
      <text x="{{fd.fold}}" y="8" font-size="9.5" fill="#2E6B4E" text-anchor="middle">pregib</text>
    </svg></div>
    <table style="width: 100%; border-collapse: collapse; font-size: 13px"><thead><tr style="text-align: left; color: #5F5A52; background: #FAF8F4"><th style="padding: 6px 10px; font-weight: 500">Deo</th><th style="padding: 6px 10px; font-weight: 500; text-align: right">Kom</th><th style="padding: 6px 10px; font-weight: 500">Mera</th><th style="padding: 6px 10px; font-weight: 500">Kant</th><th style="padding: 6px 10px; font-weight: 500">Napomena</th></tr></thead>
    <tbody><sc-for list="{{parts}}" as="p" hint-placeholder-count="11"><tr style="border-top: 1px solid #EEEAE2"><td style="padding: 6px 10px">{{p.n}}</td><td style="padding: 6px 10px; text-align: right; font-family: 'IBM Plex Mono', monospace">{{p.q}}</td><td style="padding: 6px 10px; font-family: 'IBM Plex Mono', monospace">{{p.m}}</td><td style="padding: 6px 10px; font-family: 'IBM Plex Mono', monospace">{{p.k}}</td><td style="padding: 6px 10px; color: {{p.c}}">{{p.note}}</td></tr></sc-for></tbody></table>
  </div>
</div>'''

JS = r'''
class Component extends DCLogic {
  constructor(p) { super(p); this.state = { A: 900, B: 900, D: 560, H: 720, n: 1, side: 'A' }; }
  renderVals() {
    var self = this, s = this.state, t = 18, tf = 18;
    var num = function (k, lo, hi) { return function (e) { var v = parseInt(String(e.target.value).replace(/\D/g, ''), 10); if (!isNaN(v)) { var o = {}; o[k] = Math.max(lo, Math.min(hi, v)); self.setState(o); } }; };
    var bad = function (k) { return (k === 'A' && s.A < s.D + 300) || (k === 'B' && s.B < s.D + 300); };
    var st = function (k) { return "font: 15px 'IBM Plex Mono', monospace; padding: 8px 10px; border: 1px solid " + (bad(k) ? '#C4320A' : '#DDD8CE') + "; border-radius: 6px; color: #1C1B19; width: 100%; box-sizing: border-box"; };
    var fields = [['Krak A (mm)', 'A', 600, 1400], ['Krak B (mm)', 'B', 600, 1400], ['Dubina (mm)', 'D', 300, 700], ['Visina korpusa (mm)', 'H', 500, 1000], ['Broj fahova', 'n', 0, 3]].map(function (f) { return { t: f[0], v: String(s[f[1]]), set: num(f[1], f[2], f[3]), style: st(f[1]) }; });
    var A = s.A, B = s.B, D = s.D, H = s.H;
    // side 'A': krilo uz bok on arm A (far end of A), krilo na krilo on arm B; side 'B': mirrored
    var Pa = s.side === 'A' ? A : B, Pb = s.side === 'A' ? B : A;
    var w1 = Pa - D - 3, w2 = Pb - D - tf - 3;
    var errs = [];
    ['A', 'B'].forEach(function (k) { if (bad(k)) { var w = k === s.side ? s[k] - D - 3 : s[k] - D - tf - 3; errs.push({ t: 'Krak ' + k + ' ' + s[k] + ' je kraći od ' + (D + 300) + ' (dubina ' + D + ' + 300): krilo bi bilo ' + w + ' mm. Upozorenje, unos nije blokiran.' }); } });
    var mm = function (a, b) { return a + ' × ' + b; };
    var parts = [
      ['Bok', 2, mm(H, D), '1D 0,8', ''],
      ['Dno (L)', 1, mm(A - t, B - t), '0,8 na izrezu', 'L izrez ' + mm(A - t - D, B - t - D)],
      ['Vezna letva prednja', 1, mm(A - t - D + 100, 100), '1D 0,8', 'ide kroz ugao'],
      ['Vezna letva prednja', 1, mm(B - t - D, 100), '1D 0,8', ''],
      ['Vezna letva zadnja', 1, mm(A - t, 100), '—', ''],
      ['Vezna letva zadnja', 1, mm(B - t - 100, 100), '—', '']];
    if (s.n > 0) parts.push(['Fah (L)', s.n, mm(A - t, B - t), '0,8 na izrezu', 'L izrez ' + mm(A - t - D + 20, B - t - D + 20) + ' · krak ' + (D - 20)]);
    parts.push(['Poleđina', 1, mm(A - 2, H - 4), '—', 'HDF'], ['Poleđina', 1, mm(B - 5, H - 4), '—', 'HDF · sudara se u uglu'],
      ['Krilo uz bok', 1, mm(H - 4, w1), '2D 2K 2', 'šarke 170° · krak ' + s.side], ['Krilo na krilo', 1, mm(H - 4, w2), '2D 2K 2', 'šarke krilo na krilo']);
    var sc = 180 / Math.max(H, 1), fw1 = w1 * sc * 1.2, fw2 = w2 * sc * 1.2, hh = (H - 4) * sc, x0 = 280 - (fw1 + fw2 + 6) / 2;
    // drawn as seen from the front, unfolded: krilo na krilo left, krilo uz bok right (for side A)
    var left = s.side === 'A' ? { w: fw2, l: w2, n: 'krilo na krilo' } : { w: fw1, l: w1, n: 'krilo uz bok' };
    var right = s.side === 'A' ? { w: fw1, l: w1, n: 'krilo uz bok' } : { w: fw2, l: w2, n: 'krilo na krilo' };
    var fold = x0 + left.w + 3, hx = s.side === 'A' ? x0 + left.w + 6 + right.w - 8 : x0 + 8;
    var hdx = s.side === 'A' ? x0 + 12 : x0 + left.w + 6 + right.w - 12;
    var fd = { x1: x0, w1: left.w, x2: x0 + left.w + 6, w2: right.w, h: hh, fold: fold, yb: 30 + hh, k1: 20 + 30, k2: 20 + hh - 30, hx: hx, hdx: hdx, hy1: 30, hy2: 60,
      c1: x0 + left.w / 2, c2: x0 + left.w + 6 + right.w / 2, ty: 20 + hh + 16, ty2: 20 + hh + 29, l1: (H - 4) + ' × ' + left.l, l2: (H - 4) + ' × ' + right.l, n1: left.n, n2: right.n };
    return { fields: fields, errs: errs, hingeA: s.side === 'A' ? 'true' : 'false', hingeB: s.side === 'B' ? 'true' : 'false',
      setA: function () { self.setState({ side: 'A' }); }, setB: function () { self.setState({ side: 'B' }); },
      parts: parts.map(function (p) { return { n: p[0], q: String(p[1]), m: p[2], k: p[3], note: p[4], c: p[4].indexOf('L izrez') === 0 ? '#7A5300' : '#5F5A52' }; }), fd: fd };
  }
}
'''

def page():
    body = '''<div style="font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 2800px; padding: 24px 28px; box-sizing: border-box; display: flex; flex-direction: column; gap: 18px">
  <div><h1 style="margin: 0; font-size: 26px">Ugaoni L element (Г)</h1><p style="margin: 6px 0 0; font-size: 14px; color: #5F5A52">Kuhinja Petrović: D1 (bio ugaoni slepi 1100) je ugaoni L 900 × 900, dubina 560. Ceo ugao, jedan L pod i jedan L fah, dva krila krilo na krilo; krilo uz bok na kraju kraka A.</p></div>
  <div style="display: grid; grid-template-columns: 380px minmax(0, 1fr); gap: 18px; align-items: start">
    ''' + section('Prostor → Biblioteka → Donji', LIB) + '''
    ''' + section('Tlocrt (2D)', '<div style="display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap">' + plan() + '<ul style="margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.6; color: #3A3732; max-width: 300px"><li>Obris L na oba zida, oznaka D1 u sredini.</li><li>Krila duž unutrašnjeg L: krilo uz bok (krak A) i krilo na krilo (krak B), deblja linija.</li><li>Otvaranje: luk krila uz bok oko šarki na kraju kraka A; drugo krilo se preklapa na njega (isprekidano), kružić = šarke krilo na krilo.</li><li>Lanci kota: krak A 900 duž zida A, krak B 900 duž zida B; dubina 560 na kraju kraka.</li><li>Susedi D2 i D6 počinju od kraja krakova (900).</li></ul></div>') + '''
  </div>
  <div style="display: grid; grid-template-columns: 1fr 1fr minmax(0, 1.1fr); gap: 18px; align-items: start">
    ''' + section('Pogled na zid A', wall_view('A'), 'Krak A sa krilom uz bok; krak B se vidi u preseku u uglu.') + '''
    ''' + section('Pogled na zid B', wall_view('B'), 'Krak B sa krilom na krilo; krak A u preseku.') + '''
    ''' + section('3D', '<div style="display: flex; gap: 6px; flex-wrap: wrap"><figure style="margin: 0">' + iso(False) + '<figcaption style="font-size: 12.5px; color: #5F5A52; text-align: center">Zatvoreno</figcaption></figure><figure style="margin: 0">' + iso(True) + '<figcaption style="font-size: 12.5px; color: #5F5A52; text-align: center">„Otvori fronte“: krilo uz bok na 90°, drugo preklopljeno uz njega</figcaption></figure></div>') + '''
  </div>
  ''' + section('Element D1 · Ugaoni L', EL, 'Polja menjaju delove, crtež fronti i proveru odmah (pokušaj Krak A 800). Formule: docs/KONSTRUKCIJA.md „Ugaoni L element“.') + '''
  <div style="display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr); gap: 18px; align-items: start">
    ''' + section('Krojna lista — L komadi', krojna()) + '''
    ''' + section('Brzi start (L i U kuhinja)', BRZI) + '''
    ''' + section('Greške i upozorenja', ERR) + '''
  </div>
</div>'''
    head = K.HEAD.replace('<title>Prostor — 2D editor</title>', '<title>Ugaoni L element (Г)</title>').replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    return head + K.ACSS + '</style>\n</helmet>\n' + body + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":2800}}\'>\n' + JS + '</script>\n</body>\n</html>\n'

if __name__ == '__main__':
    open(R + 'design/UgaoniL.dc.html', 'w').write(page()); print('ok')
