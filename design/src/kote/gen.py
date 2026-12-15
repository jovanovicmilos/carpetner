"""Prostor 2D: „Donji elementi: prikaži / sakrij“ + dimension chain of the wall units (Claude Code request 2026-12-15,
docs/CLAUDE_DESIGN_REQUESTS.md "Prostor (2D plan) — hide the lower units and dimension the wall units").
Patches design/Main.dc.html in place (refuses twice), regenerates MainTehnicki and writes the state boards
KoteOba (both layers, Realni), KoteGornji (lower hidden, Realni), KoteGornjiTeh (lower hidden, Tehnički),
KoteDonjiTeh (upper hidden, Tehnički).   python3 design/src/kote/gen.py"""
import os
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'

def P(s, a, b, n=1):
    assert s.count(a) == n, (a[:100], s.count(a)); return s.replace(a, b)

UPBTN = '<button type="button" class="k-ib" data-tip="Gornji elementi: prikaži / sakrij"'
LOWBTN = ('<button type="button" class="k-ib" data-tip="Donji elementi: prikaži / sakrij" aria-label="Prikaži donje elemente" aria-pressed="{{lowPressed}}" onClick="{{toggleLow}}" style="{{lowStyle}}">'
          '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l9-5 9 5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 2.5"></path>'
          '<path d="M3 13l9-5 9 5-9 5z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"></path></svg></button>\n        ')

def patch(s):
    assert 'toggleLow' not in s, 'already applied'
    s = P(s, UPBTN, LOWBTN + UPBTN)
    s = P(s, 'showUp: true, planView:', 'showUp: true, showLow: true, planView:')
    # boxes (Tehnički + selection layer)
    s = P(s, "var elBoxes = els.filter(function (e) { return s.showUp || TYPES[e.type].layer !== 'up'; })",
          "var elBoxes = els.filter(function (e) { var ly = TYPES[e.type].layer; return (s.showUp || ly !== 'up') && (s.showLow || ly !== 'low'); })")
    # Realni: shadows, lower tops, wall units drawn solid when the lower ones are hidden
    s = P(s, "        var T = TYPES[e.type]; if (T.layer === 'up') return;\n        var g = geom(wallById[e.wall]), dep = T.layer === 'low' ? 600 : T.d;",
          "        var T = TYPES[e.type]; if (T.layer === 'up' || (T.layer === 'low' && !s.showLow)) return;\n        var g = geom(wallById[e.wall]), dep = T.layer === 'low' ? 600 : T.d;")
    s = P(s, "        if (T.layer === 'low') {\n          rpath(rectW(g, sd, e.t, e.t + e.w, o0, o0 + 600), TOP, TOPL, 1 * MPX);",
          "        if (T.layer === 'low' && !s.showLow) {\n        } else if (T.layer === 'low') {\n          rpath(rectW(g, sd, e.t, e.t + e.w, o0, o0 + 600), TOP, TOPL, 1 * MPX);")
    s = P(s, "        } else if (s.showUp) {\n          rpath(rectW(g, sd, e.t + 6, e.t + e.w - 6, o0 + 6, o0 + T.d), null, '#7A5A3A', 1.1 * MPX, { da: (6 * MPX).toFixed(1) + ' ' + (4 * MPX).toFixed(1), op: 0.75 });\n        }",
          "        } else if (s.showUp && !s.showLow) {\n          rpath(rectW(g, sd, e.t, e.t + e.w, o0, o0 + T.d), '#EFE3CF', '#7A5A3A', 1.2 * MPX);\n          rpath('M' + M(mid(0, T.d - 6)) + 'L' + M(mid(e.w, T.d - 6)), null, '#C9B48F', 2 * MPX, { lc: 'butt' });\n          var cu = mid(e.w / 2, T.d / 2); rtext(cu[0], cu[1] + 3.5 * MPX, labels[e.id], { px: 9.5, f: isSel ? '#1D4632' : '#5C4024', fw: 700, mono: true, rot: rot });\n"
          "        } else if (s.showUp) {\n          rpath(rectW(g, sd, e.t + 6, e.t + e.w - 6, o0 + 6, o0 + T.d), null, '#7A5A3A', 1.1 * MPX, { da: (6 * MPX).toFixed(1) + ' ' + (4 * MPX).toFixed(1), op: 0.75 });\n        }")
    # Kote: the chain follows the visible layer — lower (+ tall) by default, wall units (+ tall) when the lower ones are hidden
    s = P(s, "els.forEach(function (e) { if (e.wall === w.id && TYPES[e.type].layer !== 'up') { hasU = true; pts.push(e.t, e.t + e.w); segName[Math.round(e.t)] = NAMES[TYPES[e.type].kind] || ''; } });",
          "var upChain = !s.showLow && s.showUp;\n        els.forEach(function (e) { var ly = TYPES[e.type].layer; if (e.wall === w.id && (upChain ? ly !== 'low' : ly !== 'up')) { hasU = true; pts.push(e.t, e.t + e.w); segName[Math.round(e.t)] = ly === 'up' ? 'GORNJI' : NAMES[TYPES[e.type].kind] || ''; } });")
    # tag at the start of the units chain when it measures the wall units
    s = P(s, "        rows.forEach(function (row) {\n          var P2 = row[0], off = row[1], total = row[2];",
          "        rows.forEach(function (row) {\n          var P2 = row[0], off = row[1], total = row[2];\n          if (upChain && hasU && !total) { var tg = at(g, out, P2[0] - 20, off); rtext(tg[0], tg[1] - 5 * MPX, 'GORNJI', { px: 8.5, f: '#1D4632', fw: 700, ls: '0.08em', rot: rot, a: 'end' }); }")
    # clearances belong to the floor units: not while they are hidden
    s = P(s, "      var runs = {};\n      els.forEach(function (e) { var T = TYPES[e.type]; if (T.layer === 'up') return;",
          "      var runs = {};\n      els.forEach(function (e) { var T = TYPES[e.type]; if (T.layer === 'up' || !s.showLow) return;")
    # handlers, rail state, context menu
    s = P(s, "      toggleUp: function () { self.setState({ showUp: !self.state.showUp }); },",
          "      toggleUp: function () { self.setState({ showUp: !self.state.showUp }); },\n      toggleLow: function () { self.setState({ showLow: !self.state.showLow }); },")
    s = P(s, "      upPressed: s.showUp ? 'true' : 'false', upStyle: s.showUp ? c.tOn : '',",
          "      upPressed: s.showUp ? 'true' : 'false', upStyle: s.showUp ? c.tOn : '', lowPressed: s.showLow ? 'true' : 'false', lowStyle: s.showLow ? c.tOn : '',")
    s = P(s, "        item(s.showUp ? 'Sakrij gornje elemente' : 'Prikaži gornje elemente', I.eye, function () { self.setState({ showUp: !self.state.showUp }); });",
          "        item(s.showLow ? 'Sakrij donje elemente' : 'Prikaži donje elemente', I.eye, function () { self.setState({ showLow: !self.state.showLow }); });\n        item(s.showUp ? 'Sakrij gornje elemente' : 'Prikaži gornje elemente', I.eye, function () { self.setState({ showUp: !self.state.showUp }); });")
    return s

TEH_FROM = "planView: (function () { try { return window.localStorage.getItem('kroj.plan2d') === 'teh' ? 'teh' : 'real'; } catch (x) { return 'real'; } })(),"

def variant(s, title, view, low, up):
    s = s.replace(TEH_FROM, "planView: '%s'," % view, 1)
    s = P(s, 'showUp: true, showLow: true,', 'showUp: %s, showLow: %s,' % (up, low))
    return s.replace('<title>', '<title>' + title + ' · ', 1)

if __name__ == '__main__':
    m = patch(open(R + 'design/Main.dc.html').read())
    open(R + 'design/Main.dc.html', 'w').write(m)
    old_t = open(R + 'design/MainTehnicki.dc.html').read()
    t = m.replace(TEH_FROM, "planView: 'teh',")
    t = t[:t.find('<title>')] + old_t[old_t.find('<title>'):old_t.find('</title>')] + t[t.find('</title>'):]
    open(R + 'design/MainTehnicki.dc.html', 'w').write(t)
    for n, ti, v, lo, up in [('KoteOba', 'Kote: oba sloja (Realni)', 'real', 'true', 'true'), ('KoteGornji', 'Kote gornjih: donji sakriveni (Realni)', 'real', 'false', 'true'),
                             ('KoteGornjiTeh', 'Kote gornjih: donji sakriveni (Tehnički)', 'teh', 'false', 'true'), ('KoteDonjiTeh', 'Kote donjih: gornji sakriveni (Tehnički)', 'teh', 'true', 'false')]:
        s = variant(m, ti, v, lo, up)
        s = P(s, 'kote: false', 'kote: true') if 'kote: false' in s else s
        open(R + 'design/%s.dc.html' % n, 'w').write(s)
    print('ok')
