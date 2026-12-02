"""Kroj tool-rail icon set (2026-12-02). 24 x 24, stroke currentColor 1.8, round caps / joins, no fills.
Same meaning = same icon on every screen. `python3 design/src/icons/icons.py` writes design/Ikonice.dc.html (the board)
and applies the set to the rails of Main, MainTehnicki, Pogled3D, Nacrti and Zid."""
import os, re, json
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'

# key: (label on the board, path)
ICONS = {
  # view (2D and 3D, also the drawing style in Nacrti)
  'tehnicki':   ('Tehnički prikaz / stil', 'M5 9h14v11H5zM5 4.5h14M5 3v3M19 3v3M9 13h6M9 16.5h4'),
  'realni':     ('Realni prikaz / Prezentacija', 'M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-3-3zM9 12c-2.2 0-4 1.6-4 4 0 1.6-1 2.6-2.5 3.2 1 .6 2.4.8 3.8.8 3 0 5.2-2.1 5.2-5'),
  'kombinovano':('Kombinovano (stil nacrta)', 'M4 4h16v16H4zM4 20 20 4M4 12l8-8M4 16l12-12'),
  # 3D mode
  'puno':       ('Puno', 'M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7zM3.5 7l8.5 4.5L20.5 7M12 11.5v10M7.5 4.8l8.5 4.6M5.5 6l8.5 4.6'),
  'providno':   ('Providno', 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'),
  'instalacije':('Instalacije', 'M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4'),
  'dan':        ('Dan', 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'),
  'vece':       ('Veče', 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'),
  # 3D camera
  'spreda':     ('Pogled spreda', 'M3 4v16M8 12h13M17 8l4 4-4 4'),
  'odozgo':     ('Odozgo', 'M12 2v10M8 8l4 4 4-4M3 16.5l9 4.5 9-4.5L12 12z'),
  'izometrija': ('Izometrija', 'M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7zM3.5 7l8.5 4.5L20.5 7M12 11.5v10'),
  # export
  'snimak':     ('Snimak PNG', 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z'),
  'zaponudu':   ('Slika za ponudu', 'M14 2.5H6v19h12V6.5zM14 2.5v4h4M8 17.5l3-3 2 2 2-2 2 3'),
  'stampaj':    ('Štampaj', 'M6 9V3h12v6M6 18H4v-7h16v7h-2M6 14h12v7H6z'),
  'pdf':        ('PDF A3 — svi nacrti', 'M14 2.5H6v19h12V6.5zM14 2.5v4h4M12 10.5v7M9 14.5l3 3 3-3'),
  # Nacrti
  'n_spreda':   ('Spreda (po zidu)', 'M3 21h18M5 21v-9h14v9M12 12v9M5 8V3h14v5z'),
  'n_odozgo':   ('Odozgo · otvaranje', 'M3 3h18v18H3zM3 13h7M10 13a7 7 0 0 0-7-7'),
  'n_radne':    ('Radne ploče', 'M2 8h20v8H2zM14 10.5h5v3h-5z'),
  'brojevi':    ('Brojevi elemenata', 'M4 9h16M4 15h16M10 3 8 21M16 3l-2 18'),
  'kote':       ('Kote', 'M3 8v8M21 8v8M3 12h18M6 9.5 3 12l3 2.5M18 9.5l3 2.5-3 2.5'),
  'otvaranje':  ('Smer otvaranja', 'M3 21h18M5 21V4h6v17M11 4a10 10 0 0 1 8.5 10'),
  # Prostor
  'izaberi':    ('Izaberi i pomeri (V)', 'M5 3l13 7-5.5 1.5L10 17z'),
  'zid':        ('Crtaj zidove (W)', 'M3 21V3h18M7 21V7h14'),
  'prilagodjen':('Prilagođeni element', 'M12 5v14M5 12h14'),
  'ponisti':    ('Poništi (Ctrl+Z)', 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3'),
  'mreza':      ('Mreža 5 cm', 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18'),
  'uglovi':     ('Pravi uglovi', 'M4 3v17h17M4 14h6v6'),
  'gornji':     ('Gornji elementi', 'M3 8l9-5 9 5-9 5zM3 13l9 5 9-5'),
  'legenda':    ('Legenda', 'M4 6h.01M4 12h.01M4 18h.01M8 6h12M8 12h12M8 18h12'),
  'odstupanja': ('Odstupanja zidova ×20', 'M3 9c3-3.5 6 3.5 9 0s6-3.5 9 0M3 16h18'),
  'biblioteka': ('Elementi (desna traka)', 'M3 3h18v18H3zM15 3v18'),
  'konfigurator':('Otvori u konfiguratoru', 'M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4'),
  'sacuvaj':    ('Sačuvaj kao šablon', 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7'),
  # Zid
  'nazad':      ('Nazad na plan', 'M19 12H5M11 18l-6-6 6-6'),
  'fronte':     ('Fronte', 'M4 3h16v18H4zM12 3v18M9.5 12h.01M14.5 12h.01'),
  'voda':       ('Dodaj vodu', 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'),
  'struja':     ('Dodaj struju', 'M13 2 5 14h6l-1 8 8-12h-6z'),
  'gas':        ('Dodaj gas', 'M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-4 2-5 0 2 1 3 2 3 0-3 0-5 1-8z'),
}
GROUPS = [('Vrsta prikaza (2D, 3D, stil nacrta)', ['tehnicki', 'realni', 'kombinovano']),
          ('3D način i svetlo', ['puno', 'providno', 'instalacije', 'dan', 'vece']),
          ('3D kamera', ['spreda', 'odozgo', 'izometrija']),
          ('Izvoz i štampa', ['snimak', 'zaponudu', 'stampaj', 'pdf']),
          ('Nacrti', ['n_spreda', 'n_odozgo', 'n_radne', 'brojevi', 'kote', 'otvaranje']),
          ('Elementi i Konfigurator', ['konfigurator', 'sacuvaj']),
          ('Prostor (2D)', ['izaberi', 'zid', 'prilagodjen', 'ponisti', 'mreza', 'uglovi', 'gornji', 'legenda', 'odstupanja', 'biblioteka']),
          ('Pogled na zid', ['nazad', 'fronte', 'voda', 'struja', 'gas'])]

def svg(key, size=20):
    return ('<svg width="%d" height="%d" viewBox="0 0 24 24" aria-hidden="true"><path d="%s" fill="none" stroke="currentColor" '
            'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>') % (size, size, ICONS[key][1])

def swap(html, label, key, size=20):
    """Replace the first <svg>…</svg> after aria-label="label" (inside that control) with the set's icon."""
    i = html.find('aria-label="%s"' % label)
    assert i >= 0, label
    a = html.index('<svg', i); b = html.index('</svg>', a) + 6
    assert a - i < 600, label
    return html[:a] + svg(key, size) + html[b:]

def js(html, old, key):
    assert old in html, old[:40]
    return html.replace(old, ICONS[key][1])

def apply():
    for f in ('Main', 'MainTehnicki'):
        p = R + 'design/%s.dc.html' % f; h = open(p).read()
        for lab, k in [('Prikaži biblioteku elemenata', 'biblioteka'), ('Izaberi i pomeri', 'izaberi'), ('Crtaj zidove', 'zid'), ('Prilagođeni element', 'prilagodjen'),
                       ('Poništi', 'ponisti'), ('Mreža 50 mm', 'mreza'), ('Pravi uglovi', 'uglovi'), ('Prikaži gornje elemente', 'gornji'), ('Legenda plana', 'legenda'),
                       ('Tehnički prikaz', 'tehnicki'), ('Realni prikaz', 'realni'), ('Kote i prolazi', 'kote')]:
            h = swap(h, lab, k, 18)
        open(p, 'w').write(h)
    p = R + 'design/Pogled3D.dc.html'; h = open(p).read()
    for lab, k in [('Tehnički prikaz', 'tehnicki'), ('Realni prikaz', 'realni'), ('Puno', 'puno'), ('Providno', 'providno'), ('Instalacije', 'instalacije'),
                   ('Pogled spreda', 'spreda'), ('Odozgo', 'odozgo'), ('Izometrija', 'izometrija'), ('Snimak PNG', 'snimak'), ('Slika za ponudu', 'zaponudu')]:
        h = swap(h, lab, k)
    h = re.sub(r"\['day', 'Dan', '[^']*'\]", "['day', 'Dan', '%s']" % ICONS['dan'][1], h)
    h = re.sub(r"\['night', 'Veče', '[^']*'\]", "['night', 'Veče', '%s']" % ICONS['vece'][1], h)
    open(p, 'w').write(h)
    p = R + 'design/Nacrti.dc.html'; h = open(p).read()
    for k, lab in [('n_spreda', 'front'), ('n_odozgo', 'top'), ('n_radne', 'pdt')]:
        h = re.sub(r"\['%s', '([^']*)', '[^']*'\]" % lab, lambda m, k=k, lab=lab: "['%s', '%s', '%s']" % (lab, m.group(1), ICONS[k][1]), h, count=1)
    for k, lab in [('realni', 'present'), ('kombinovano', 'combo'), ('tehnicki', 'tech')]:
        h = re.sub(r"\['%s', '([^']*)', '[^']*'," % lab, lambda m, k=k, lab=lab: "['%s', '%s', '%s'," % (lab, m.group(1), ICONS[k][1]), h, count=1)
    for k, lab in [('brojevi', 'num'), ('kote', 'dim'), ('otvaranje', 'open'), ('instalacije', 'inst')]:
        h = re.sub(r"\['%s', '([^']*)', '[^']*'\]" % lab, lambda m, k=k, lab=lab: "['%s', '%s', '%s']" % (lab, m.group(1), ICONS[k][1]), h, count=1)
    h = swap(h, 'Štampaj', 'stampaj'); h = swap(h, 'PDF A3 — svi nacrti', 'pdf')
    open(p, 'w').write(h)
    p = R + 'design/Zid.dc.html'; h = open(p).read()
    for lab, k in [('Nazad na plan', 'nazad'), ('Fronte', 'fronte'), ('Instalacije kroz korpus', 'instalacije'), ('Dodaj vodu', 'voda'), ('Dodaj struju', 'struja'), ('Dodaj gas', 'gas')]:
        h = swap(h, lab, k)
    open(p, 'w').write(h)

def board():
    head = open(R + 'design/Nacrti.dc.html').read()
    css = head[head.index('.r-rail{'):head.index('</style>', head.index('.r-rail{'))]
    cells = ''
    for title, keys in GROUPS:
        cells += '<section style="display: flex; flex-direction: column; gap: 10px"><h2 style="margin: 0; font-size: 15px; font-weight: 600">%s</h2><div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px">' % title
        for k in keys:
            cells += ('<div style="display: flex; align-items: center; gap: 10px; background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 10px; padding: 10px">'
                      '<span class="r-ib" style="cursor: default">%s</span><span class="r-ib" aria-checked="true" style="cursor: default; background: #1F2B24; color: #FFFFFF">%s</span><span class="r-ib" style="cursor: default; background: #E2EFE6; color: #1D4632">%s</span>'
                      '<span style="display: flex; flex-direction: column; min-width: 0"><span style="font-size: 13px; font-weight: 500">%s</span><span style="font: 11px \'IBM Plex Mono\', monospace; color: #8A8378">%s</span></span></div>') % (svg(k), svg(k), svg(k), ICONS[k][0], k)
        cells += '</div></section>\n'
    html = ('<!doctype html>\n<html lang="sr">\n<head>\n<meta charset="utf-8">\n<title>Ikonice traka alata</title>\n<script src="./support.js"></script>\n</head>\n<body>\n<x-dc>\n<helmet>\n'
            '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;display=swap" rel="stylesheet">\n'
            '<style>\nbody{margin:0;background:#F3F1EC}\n' + css + '</style>\n</helmet>\n'
            '<div style="font-family: \'IBM Plex Sans\', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 1000px; padding: 28px 32px; box-sizing: border-box; display: flex; flex-direction: column; gap: 20px">'
            '<div><h1 style="margin: 0; font-size: 26px">Ikonice traka alata</h1><p style="margin: 6px 0 0; font-size: 14px; color: #5F5A52">24 × 24, linija 1,8, zaobljeni krajevi, currentColor. Svaki red: obično · izabrano (tamno) · uključeno (zeleno). Ista stvar = ista ikonica na svim ekranima. Izvor: design/src/icons/icons.py</p></div>\n'
            + cells + '</div>\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":1000}}\'>\nclass Component extends DCLogic { renderVals() { return {}; } }\n</script>\n</body>\n</html>\n')
    open(R + 'design/Ikonice.dc.html', 'w').write(html)
    json.dump({k: v[1] for k, v in ICONS.items()}, open(R + 'design/src/icons/icons.json', 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    apply(); board(); print('ok', len(ICONS))
