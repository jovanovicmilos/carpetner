var ORDER = Object.keys(ROOMS);
var ROLE_COL = { zid: '#1C1B19', otvor: '#2E6B4E', ne: '#B5AEA2' };
var BAND = { base: 'donji', wall: 'gornji', tall: 'visoki' };
var SOL = { silikon: 'silikon', lajsna: 'zidna lajsna', maska: 'maska', skrojiti: 'skrojiti', proveri: 'proveri meru' };
function f1(v) { return (Math.round(v * 10) / 10).toString().replace('.', ','); }
function th(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function P(x, y) { return Math.round(x) + ' ' + Math.round(y); }

/** Wall geometry in plan (SVG) coordinates: unit vector along, normal INTO the room (towards the centroid). */
function geo(R) {
  var cx = 0, cy = 0;
  R.walls.forEach(function (w) { cx += w.a[0]; cy += w.a[1]; });
  cx /= R.walls.length; cy /= R.walls.length;
  return R.walls.map(function (w) {
    var dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], L = Math.hypot(dx, dy), u = [dx / L, dy / L], n = [-u[1], u[0]];
    var mx = (w.a[0] + w.b[0]) / 2, my = (w.a[1] + w.b[1]) / 2;
    if ((cx - mx) * n[0] + (cy - my) * n[1] < 0) n = [-n[0], -n[1]];
    var pt = function (t, d) { return [w.a[0] + u[0] * t + n[0] * d, w.a[1] + u[1] * t + n[1] * d]; };
    var dev = function (t) {
      var p = w.prof; if (!p.length) return 0;
      for (var i = 0; i + 1 < p.length; i++) if (t <= p[i + 1][0]) return p[i][1] + (p[i + 1][1] - p[i][1]) * (t - p[i][0]) / (p[i + 1][0] - p[i][0] || 1);
      return p[p.length - 1][1];
    };
    return { w: w, L: L, u: u, n: n, pt: pt, dev: dev };
  });
}

class Component extends DCLogic {
  constructor(p) {
    super(p);
    var roles = {};
    ORDER.forEach(function (k) { roles[k] = {}; ROOMS[k].raw.layers.forEach(function (l) { roles[k][l.n] = l.role; }); });
    this.state = { room: '08-kombinovano', mode: 'prep', keep: true, roles: roles, check: {}, plumb: {}, floor: {}, open: true };
  }
  renderVals() {
    var self = this, st = this.state, R = ROOMS[st.room], roles = st.roles[st.room], G = geo(R);
    var bb = R.bbox, pad = Math.max(bb[2] - bb[0], bb[3] - bb[1]) * 0.12 + 300;
    var vx = bb[0] - pad, vy = bb[1] - pad, vw = bb[2] - bb[0] + 2 * pad, vh = bb[3] - bb[1] + 2 * pad;
    if (vw / vh < 780 / 430) { var nw = vh * 780 / 430; vx -= (nw - vw) / 2; vw = nw; } else { var nh = vw * 430 / 780; vy -= (nh - vh) / 2; vh = nh; }
    var k = vw / 780; // plan units per screen px
    var paths = [], texts = [], hasWalls = R.raw.layers.some(function (l) { return roles[l.n] === 'zid'; });
    var path = function (d, s, w, f, da, op) { paths.push({ d: d, s: s || 'none', w: (w || 1) * k, f: f || 'none', da: da ? (da * k) + ' ' + (da * k) : 'none', op: op == null ? 1 : op }); };
    var text = function (x, y, t, o) { o = o || {}; texts.push({ x: Math.round(x), y: Math.round(y), t: t, fs: (o.fs || 12) * k, f: o.f || '#1C1B19', a: o.a || 'middle', fw: o.fw || 500, ff: o.mono ? "'IBM Plex Mono', monospace" : "'IBM Plex Sans', sans-serif" }); };
    var pill = function (x, y, t, bg, fg, fs) {
      fs = fs || 11.5; var w = (t.length * fs * 0.56 + 14) * k, h = (fs + 9) * k, r = h / 2;
      path('M' + P(x - w / 2 + r, y - h / 2) + 'H' + Math.round(x + w / 2 - r) + 'A' + Math.round(r) + ' ' + Math.round(r) + ' 0 0 1 ' + P(x + w / 2 - r, y + h / 2) + 'H' + Math.round(x - w / 2 + r) + 'A' + Math.round(r) + ' ' + Math.round(r) + ' 0 0 1 ' + P(x - w / 2 + r, y - h / 2) + 'Z', 'none', 1, bg);
      text(x, y + fs * 0.36 * k, t, { fs: fs, f: fg, fw: 600 });
    };
    var badge = function (x, y, t, bg) {
      var r = 11 * k;
      path('M' + P(x - r, y) + 'a' + Math.round(r) + ' ' + Math.round(r) + ' 0 1 0 ' + Math.round(2 * r) + ' 0a' + Math.round(r) + ' ' + Math.round(r) + ' 0 1 0 ' + Math.round(-2 * r) + ' 0', 'none', 1, bg);
      text(x, y + 4.2 * k, t, { fs: 12, f: '#FFFFFF', fw: 700 });
    };
    var rawPaths = function (faint) {
      R.raw.layers.forEach(function (l, i) {
        var d = '';
        R.raw.segs.forEach(function (s) { if (s[4] === i) d += 'M' + P(s[0], s[1]) + 'L' + P(s[2], s[3]); });
        var role = roles[l.n];
        if (faint) path(d, role === 'ne' ? '#E4DFD6' : '#CFC8BC', 1, null, role === 'ne' ? 3 : 0);
        else path(d, ROLE_COL[role], role === 'zid' ? 1.7 : role === 'otvor' ? 1.4 : 1, null, role === 'ne' ? 3 : 0);
      });
      if (!faint) R.raw.texts.forEach(function (t) { var role = roles[R.raw.layers[t[4]].n]; text(t[0], t[1], t[3], { fs: Math.max(9, t[2] / k), f: ROLE_COL[role], a: 'start', fw: 400 }); });
    };
    var face = function (g, ex) {
      var d = '', n = Math.max(8, Math.round(g.L / 50));
      for (var i = 0; i <= n; i++) { var t = g.L * i / n, p = g.pt(t, (st.keep ? g.dev(t) : 0) * ex); d += (i ? 'L' : 'M') + P(p[0], p[1]); }
      return d;
    };
    var col = (R.detect && R.detect.columns) || [], hide = {}, merged = {};
    col.forEach(function (c) { c.walls.forEach(function (id) { hide[id] = 'col'; }); hide[c.parentWalls[1]] = 'merged'; merged[c.parentWalls[0]] = c; });
    var gid = function (id) { return G.filter(function (x) { return x.w.id === id; })[0]; };
    var mlen = function (g) { var c = merged[g.w.id]; return c ? Math.round(g.L + c.width + gid(c.parentWalls[1]).L) : Math.round(g.L); };
    var nWalls = G.length - Object.keys(hide).length;
    var walls = hasWalls ? nWalls : 0, openings = R.openings.length;
    if (st.mode === 'raw') rawPaths(false);
    else if (!hasWalls) rawPaths(true);
    else if (st.mode === 'prep') {
      rawPaths(true);
      var fill = '';
      G.forEach(function (g, i) { var p = g.pt(0, 0); fill += (i ? 'L' : 'M') + P(p[0], p[1]); });
      path(fill + 'Z', 'none', 1, '#E9F3EC', null, 0.9);
      G.forEach(function (g) { if (hide[g.w.id] === 'col') path(face(g, 1), '#6B4A33', 2, null, 5); else path(face(g, 1), '#2E6B4E', 3.2); });
      R.openings.forEach(function (o) {
        var g = G.filter(function (x) { return x.w.id === o.wall; })[0];
        var a = g.pt(o.offset, 0), b = g.pt(o.offset + o.width, 0);
        if (o.kind === 'window') { path('M' + P(a[0], a[1]) + 'L' + P(b[0], b[1]), '#4A86B8', 6); }
        else {
          path('M' + P(a[0], a[1]) + 'L' + P(b[0], b[1]), '#FFFFFF', 7);
          var r = o.width, e = g.pt(o.offset, r);
          path('M' + P(e[0], e[1]) + 'A' + r + ' ' + r + ' 0 0 ' + ((g.u[0] * g.n[1] - g.u[1] * g.n[0]) > 0 ? 0 : 1) + ' ' + P(b[0], b[1]) + 'M' + P(a[0], a[1]) + 'L' + P(e[0], e[1]), '#2E6B4E', 1.2, null, 0);
        }
      });
      G.forEach(function (g, i) {
        if (!hide[g.w.id]) {
          var ml = mlen(g), m = g.pt(ml / 2, -(g.w.th || 200) - 34 * k);
          badge(m[0], m[1], g.w.id, '#1F2B24');
          text(m[0], m[1] + 30 * k, String(ml), { fs: 11, f: '#5F5A52', mono: true });
        }
        if (Math.abs(g.w.ang - 90) >= 0.05 && Math.abs(g.w.ang - 270) >= 0.05) {
          var prev = G[(i + G.length - 1) % G.length], c = g.pt(0, 0), dx = g.n[0] + prev.n[0], dy = g.n[1] + prev.n[1], dl = Math.hypot(dx, dy) || 1;
          pill(c[0] + dx / dl * 70 * k, c[1] + dy / dl * 70 * k, f1(g.w.ang) + '°', '#FBE3D3', '#7C2D0A');
        }
      });
      if (R.detect) {
        col.forEach(function (c) { var g = gid(c.walls[1]), m = g.pt(g.L / 2, 30 * k + 0); pill(m[0], m[1], 'Stub ' + c.width + '×' + c.depth + ' → prepreka', '#1F2B24', '#FFFFFF'); });
        (R.detect.niches || []).forEach(function (c) { var g = G.filter(function (x) { return x.w.id === c.walls[1]; })[0], m = g.pt(g.L / 2, 260); pill(m[0], m[1], 'Niša ' + c.width + '×' + c.depth + ' · ostaje zid', '#FFFFFF', '#1D4632'); });
      }
    } else {
      // deviations ×20 + strips for the runs
      G.forEach(function (g) { var a = g.pt(0, 0), b = g.pt(g.L, 0); path('M' + P(a[0], a[1]) + 'L' + P(b[0], b[1]), '#C9C2B6', 1, null, 4); });
      G.forEach(function (g) { path(face(g, 20), '#1F2B24', 2.4); });
      var off = { base: 330, tall: 330, wall: 560 }, col = { base: '#2E6B4E', tall: '#C49A6C', wall: '#6B4A33' };
      R.exp.runs.forEach(function (r) {
        var g = G.filter(function (x) { return x.w.id === r.wall; })[0], a = g.pt(r.from, off[r.band]), b = g.pt(r.to, off[r.band]);
        path('M' + P(a[0], a[1]) + 'L' + P(b[0], b[1]), col[r.band], 10, null, 0, 0.28);
        r.strips.forEach(function (s) {
          var a2 = g.pt(s.from, off[r.band]), b2 = g.pt(s.to, off[r.band]), m = g.pt((s.from + s.to) / 2, off[r.band] + 34 * k);
          path('M' + P(a2[0], a2[1]) + 'L' + P(b2[0], b2[1]), '#C2410C', 10);
          text(m[0], m[1] + (r.band === 'tall' ? -58 * k : 0), f1(s.maxGap) + ' · ' + SOL[s.solution], { fs: 11, f: '#7C2D0A', fw: 600 });
        });
      });
      G.forEach(function (g, i) {
        if (Math.abs(g.w.ang - 90) >= 0.05 && Math.abs(g.w.ang - 270) >= 0.05) {
          var prev = G[(i + G.length - 1) % G.length], c = g.pt(0, 0), dx = g.n[0] + prev.n[0], dy = g.n[1] + prev.n[1], dl = Math.hypot(dx, dy) || 1;
          pill(c[0] + dx / dl * 70 * k, c[1] + dy / dl * 70 * k, f1(g.w.ang) + '°', '#FBE3D3', '#7C2D0A');
        }
        var m = g.pt(g.L / 2, -(g.w.th || 200) - 34 * k); badge(m[0], m[1], g.w.id, '#1F2B24');
      });
    }
    var warn = hasWalls ? R.exp.warnings.length : 0;

    // walls table
    var rows = (hasWalls ? G : []).filter(function (g) { return !hide[g.w.id]; }).map(function (g) {
      var bad = Math.abs(g.w.ang - 90) >= 0.3 && Math.abs(g.w.ang - 270) >= 0.3, flat = st.keep ? g.w.flat : 0, pl = st.plumb[g.w.id] != null ? st.plumb[g.w.id] : g.w.plumb;
      return { id: g.w.id, len: merged[g.w.id] ? mlen(g) + ' · stub na ' + merged[g.w.id].offset : String(Math.round(g.L)), ang: f1(g.w.ang) + '°', angStyle: bad ? 'color: #7C2D0A; font-weight: 600' : '',
        flat: flat ? f1(flat) + ' mm' : '—', flatStyle: flat > 2 ? 'color: #7C2D0A; font-weight: 600' : '',
        plumb: pl ? f1(pl) + ' mm' : '—', plumbStyle: pl > 2 ? 'color: #7C2D0A; font-weight: 600' : '' };
    });

    var tabStyle = function (on) { return on ? '' : ''; };
    var modes = [['raw', 'Crtež'], ['prep', 'Prepoznato'], ['dev', 'Odstupanja ×20']].map(function (m) {
      return { t: m[1], sel: st.mode === m[0] ? 'true' : 'false', pick: function () { self.setState({ mode: m[0] }); } };
    });
    var examples = ORDER.map(function (id) {
      return { t: id.slice(0, 2), title: ROOMS[id].name, sel: st.room === id ? 'true' : 'false', pick: function () { self.setState({ room: id }); } };
    });
    var layers = R.raw.layers.map(function (l) {
      var cur = roles[l.n];
      var set = function (r) { return function () { var nr = Object.assign({}, st.roles); nr[st.room] = Object.assign({}, roles); nr[st.room][l.n] = r; self.setState({ roles: nr }); }; };
      return { n: l.n, cnt: l.cnt + (l.cnt === 1 ? ' entitet' : ' entiteta'), dot: 'width: 10px; height: 10px; border-radius: 3px; flex: none; background: ' + ROLE_COL[cur],
        opts: [['zid', 'Zidovi'], ['otvor', 'Otvori'], ['ne', 'Ne uvozi']].map(function (o) { return { t: o[1], sel: cur === o[0] ? 'true' : 'false', pick: set(o[0]) }; }) };
    });
    var g0 = G[0], wallA = mlen(g0);
    var scanner = R.style === 'skener', arch = R.style === 'arhitekta';
    var plumbIn = (hasWalls ? G : []).filter(function (g) { return !hide[g.w.id]; }).slice(0, 4).map(function (g) {
      var v = st.plumb[g.w.id] != null ? st.plumb[g.w.id] : (g.w.plumb || '');
      return { id: g.w.id, v: String(v), ch: function (e) { var p = Object.assign({}, st.plumb); p[g.w.id] = Number(e.target.value) || 0; self.setState({ plumb: p }); } };
    });
    var fl = st.floor[st.room] != null ? st.floor[st.room] : (R.floor ? Math.abs(R.floor.end - R.floor.start) : '');
    var keepOpts = [[true, 'Zadrži stvarni oblik'], [false, 'Ispravi zidove']].map(function (o) { return { t: o[1], sel: st.keep === o[0] ? 'true' : 'false', pick: function () { self.setState({ keep: o[0] }); } }; });
    var ext = { cad: 'Crtež iz CAD programa', skener: 'Izvoz sa laserskog skenera', arhitekta: 'Plan arhitekte' }[R.style];
    return {
      open: st.open, closed: !st.open, reopen: function () { self.setState({ open: true }); }, close: function () { self.setState({ open: false }); },
      vb: [Math.round(vx), Math.round(vy), Math.round(vw), Math.round(vh)].join(' '), paths: paths, texts: texts,
      modes: modes, examples: examples, layers: layers, rows: rows, hasRows: rows.length > 0, noWalls: !hasWalls,
      fileName: st.room + '.dxf', fileMeta: 'DXF R12 · ' + f1(R.size / 1024) + ' KB · jedinice mm ($INSUNITS)',
      fileKind: ext, about: R.about, roomName: R.name,
      ents: th(R.raw.ents) + ' entiteta u ' + R.raw.layers.length + (R.raw.layers.length < 5 ? ' sloja' : ' slojeva'),
      wallA: String(st.check[st.room] || wallA), wallALabel: 'Zid A u crtežu: ' + wallA + ' mm',
      checkCh: function (e) { var c = Object.assign({}, st.check); c[st.room] = e.target.value; self.setState({ check: c }); },
      scaleNote: (function () { var v = Number(st.check[st.room]); if (!v || Math.abs(v - wallA) < 3) return 'Mera se slaže — razmera 1 : 1.'; return 'Razmera ' + f1(v / wallA * 100) + ' % — ceo crtež se skalira.'; })(),
      scanner: scanner, scanNote: th(R.raw.points) + ' tačaka skenera → ' + nWalls + ' zida. Odstupanja od prave linije čuvaju se kao profil zida.',
      notScanner: !scanner, cadNote: arch ? 'Dve linije po zidu: uzima se unutrašnja strana izabrane prostorije, debljina zida iz razmaka linija.' : 'Zidovi su zatvorena linija na sloju zidova; luk i krivina se dele na zidove sa profilom.',
      arch: arch, keepOpts: keepOpts, plumbIn: plumbIn, hasPlumb: plumbIn.length > 0,
      floorV: String(fl), floorCh: function (e) { var f = Object.assign({}, st.floor); f[st.room] = Number(e.target.value) || 0; self.setState({ floor: f }); },
      sum: walls + (walls === 1 ? ' zid' : walls < 5 ? ' zida' : ' zidova') + ' · ' + openings + (openings === 1 ? ' otvor' : ' otvora') + (col.length ? ' · ' + col.length + ' prepreka' : ''),
      warnTxt: warn ? warn + (warn === 1 ? ' upozorenje za montažu' : warn < 5 ? ' upozorenja za montažu' : ' upozorenja za montažu') : 'Bez upozorenja',
      warnStyle: warn ? 'color: #7C2D0A; background: #FBE3D3; border: 1px solid #F0B08C' : 'color: #1F5A2A; background: #E4F1E6; border: 1px solid #B9D8BF',
      loadTxt: 'Učitaj u prostor', canLoad: hasWalls, cantLoad: !hasWalls
    };
  }
}
