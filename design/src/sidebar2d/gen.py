"""Prostor 2D: the two right-hand panels told apart (user 2026-12-04: "kad se otvore i jedan i drugi, nabacano, nema vizuelnog
odvajanja … i još malo smanjiti sidebar skroz desno kad je zatvoren").
- Svojstva izabranog = a floating card in the selection colour: 8 px off the plan edges and off the Biblioteka (plan shows
  between them), green header band (#E2EFE6, 3 px #2E6B4E top line), stronger shadow. Biblioteka stays a flat white column.
- Biblioteka closed = a 56 px rail on the right (same as the left tool rail): open button + Donji / Gornji / Visoki / Prepreke.
Patches design/Main.dc.html in place (refuses to run twice), regenerates MainTehnicki, writes MainIzabrano (D2 selected,
Biblioteka open) and MainBibliotekaUska (D2 selected, Biblioteka closed).  python3 design/src/sidebar2d/gen.py"""
import os, sys, json
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
IC = json.load(open(R + 'design/src/icons/icons.json'))

def ico(key):
    return path('<path d="%s"/>' % IC[key])

def path(d): return '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'
G_DONJI = path('<rect x="4" y="11" width="16" height="9" rx="1"/><path d="M4 15h16M12 11v9"/>')
G_GORNJI = path('<rect x="4" y="4" width="16" height="8" rx="1"/><path d="M12 4v8M3 20h18"/>')
G_VISOKI = path('<rect x="7" y="3" width="10" height="18" rx="1"/><path d="M7 12h10"/>')
G_PREP = path('<rect x="5" y="4" width="6" height="16" rx="1"/><path d="M15 8h4M15 12h4M15 16h4"/>')

CSS = '''.k-rr .k-ib[data-tip]:hover::after,.k-rr .k-ib[data-tip]:focus-visible::after{left:auto;right:calc(100% + 10px);top:50%;transform:translateY(-50%)}
.k-props-hd{margin:0 -16px;padding:12px 16px;background:#E2EFE6;border-bottom:1px solid #B9D8BF;border-radius:11px 11px 0 0}
'''

OLD_ASIDE = 'style="position: absolute; right: 8px; top: 60px; z-index: 28; width: 300px; max-height: calc(100% - 124px); overflow-y: auto; background: #FFFFFF; border: 1px solid #DDD8CE; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.10), 0 2px 4px -2px rgba(0,0,0,0.10); padding: 16px; display: flex; flex-direction: column; gap: 16px; box-sizing: border-box">'
NEW_ASIDE = 'style="position: absolute; right: 8px; top: 60px; z-index: 28; width: 300px; max-height: calc(100% - 112px); overflow-y: auto; background: #FFFFFF; border: 1px solid #B9D8BF; border-top: 3px solid #2E6B4E; border-radius: 12px; box-shadow: 0 12px 28px -6px rgba(28,27,25,0.22), 0 2px 6px rgba(28,27,25,0.08); padding: 0 16px 16px; display: flex; flex-direction: column; gap: 16px; box-sizing: border-box">'
OLD_HD = '''          <div style="display: flex; align-items: flex-start; gap: 8px">
            <div style="flex: 1; min-width: 0"><div style="font-size: 12px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #2E6B4E">{{inspKind}}</div><h2 style="margin: 2px 0 0; font-size: 18px">{{selTitle}}</h2></div>'''
NEW_HD = '''          <div class="k-props-hd" style="display: flex; align-items: flex-start; gap: 8px; position: sticky; top: 0; z-index: 1">
            <div style="flex: 1; min-width: 0"><div style="font-size: 12px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #1D4632; display: flex; align-items: center; gap: 6px"><span aria-hidden="true" style="width: 8px; height: 8px; border-radius: 2px; background: #2E6B4E"></span>{{inspKind}}</div><h2 style="margin: 2px 0 0; font-size: 18px; color: #1C1B19">{{selTitle}}</h2></div>'''

def rail():
    b = lambda tip, lab, on, svg: '<button type="button" class="k-ib" data-tip="%s" aria-label="%s" onClick="{{%s}}">%s</button>' % (tip, lab, on, svg)
    return ('\n  <sc-if value="{{libClosed}}" hint-placeholder-val="{{ false }}">\n'
            '  <aside aria-label="Biblioteka (sklopljena)" class="k-rail k-rr" style="order: 3; flex: 0 0 56px; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 0; background: #FFFFFF; border-left: 1px solid #DDD8CE; box-sizing: border-box">\n    '
            + b('Proširi biblioteku: pretraga, prepreke, ručke', 'Proširi biblioteku', 'toggleLib', ico('biblioteka'))
            + '\n    <span class="ui-vsep"></span>\n    '
            + b('Donji elementi', 'Biblioteka: donji elementi', 'libOpenEl', G_DONJI)
            + b('Gornji elementi', 'Biblioteka: gornji elementi', 'libOpenEl', G_GORNJI)
            + b('Visoki elementi', 'Biblioteka: visoki elementi', 'libOpenEl', G_VISOKI)
            + b('Prepreke i instalacije', 'Biblioteka: prepreke i instalacije', 'libOpenOb', G_PREP)
            + '\n  </aside>\n  </sc-if>')

def patch(s):
    assert 'k-props-hd' not in s, 'already applied'
    s = s.replace('</style>', CSS + '</style>', 1)
    assert s.count(OLD_ASIDE) == 1 and s.count(OLD_HD) == 1
    s = s.replace(OLD_ASIDE, NEW_ASIDE).replace(OLD_HD, NEW_HD)
    # left rail no longer holds the "show library" button
    a = s.index('        <sc-if value="{{libClosed}}" hint-placeholder-val="{{ false }}">\n          <button type="button" class="k-ib" data-tip="Biblioteka elemenata"')
    b = s.index('</sc-if>', a) + len('</sc-if>\n')
    s = s[:a] + s[b:]
    # right rail when closed
    a = s.index('class="k-lib"'); b = s.index('</aside>\n  </sc-if>\n', a) + len('</aside>\n  </sc-if>')
    s = s[:b] + rail() + s[b:]
    s = s.replace("libOpen: s.libOpen, libClosed: !s.libOpen, toggleLib: function () { self.setState({ libOpen: !self.state.libOpen }); },",
                  "libOpen: s.libOpen, libClosed: !s.libOpen, toggleLib: function () { self.setState({ libOpen: !self.state.libOpen }); }, libOpenEl: function () { self.setState({ libOpen: true, libTab: 'el' }); }, libOpenOb: function () { self.setState({ libOpen: true, libTab: 'obs' }); },", 1)
    assert 'libOpenEl: function' in s
    return s

def variant(s, title, lib):
    s = s.replace("sel: null, draft: null,", "sel: { kind: 'el', id: 'D2' }, draft: null,", 1)
    s = s.replace('libOpen: true, inspOpen: true,', 'libOpen: %s, inspOpen: true,' % ('true' if lib else 'false'), 1)
    s = s.replace('<title>', '<title>' + title + ' · ', 1)
    assert "id: 'D2' }, draft" in s
    return s

TEH_FROM = "planView: (function () { try { return window.localStorage.getItem('kroj.plan2d') === 'teh' ? 'teh' : 'real'; } catch (x) { return 'real'; } })(),"

if __name__ == '__main__':
    m = patch(open(R + 'design/Main.dc.html').read())
    open(R + 'design/Main.dc.html', 'w').write(m)
    assert m.count(TEH_FROM) == 1
    t = m.replace(TEH_FROM, "planView: 'teh',")
    old_t = open(R + 'design/MainTehnicki.dc.html').read()
    i = old_t.find('<title>'); j = old_t.find('</title>')
    m_i = t.find('<title>'); m_j = t.find('</title>')
    t = t[:m_i] + old_t[i:j] + t[m_j:]
    open(R + 'design/MainTehnicki.dc.html', 'w').write(t)
    open(R + 'design/MainIzabrano.dc.html', 'w').write(variant(m, 'Izabran element uz otvorenu biblioteku', True))
    open(R + 'design/MainBibliotekaUska.dc.html', 'w').write(variant(m, 'Sklopljena biblioteka (56 px)', False))
    print('ok')
