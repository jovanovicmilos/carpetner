var R = ROOMS['08-kombinovano'];
function f1(v) { return (Math.round(v * 10) / 10).toString().replace('.', ','); }
function m2(v) { return (Math.round(v / 10) / 100).toFixed(2).replace('.', ','); }
function P(x, y) { return Math.round(x) + ' ' + Math.round(y); }
var UNITS = [
  { id: 'D1', t: 'donji 600', x: 0, w: 600, band: 'base' }, { id: 'D2', t: 'sudopera 800', x: 600, w: 800, band: 'base' },
  { id: 'D3', t: 'fioke 600', x: 1400, w: 600, band: 'base' }, { id: 'D4', t: 'rerna 600', x: 2000, w: 600, band: 'base' },
  { id: 'D5', t: 'donji 600', x: 2600, w: 600, band: 'base' }, { id: 'V1', t: 'visoki 600', x: 3200, w: 600, band: 'tall' },
  { id: 'G1', t: '', x: 0, w: 800, band: 'wall' }, { id: 'G2', t: '', x: 800, w: 800, band: 'wall' },
  { id: 'G3', t: '', x: 1600, w: 800, band: 'wall' }, { id: 'G4', t: '', x: 2400, w: 800, band: 'wall' }
];
var OPTS = {
  base: [['lajsna', 'Zidna lajsna'], ['skrojiti', 'Skrojiti radnu ploču'], ['silikon', 'Silikon'], ['nista', 'Ništa (prihvatam)']],
  wall: [['maska', 'Maska (pokrivna lajsna)'], ['skrojiti', 'Skrojiti stranicu'], ['silikon', 'Silikon'], ['nista', 'Ništa (prihvatam)']],
  corner: [['passe', 'Passe skrojiti (+20 mm)'], ['stranica', 'Produžena stranica'], ['nista', 'Ništa (prihvatam)']],
  floor: [['sokla', 'Skrojiti soklu po podu'], ['nista', 'Ništa (nogice su dovoljne)']]
};
OPTS.tall = OPTS.wall;
var BANDN = { base: 'Donji elementi', wall: 'Gornji elementi', tall: 'Visoki element', corner: 'Ugao A/B', floor: 'Pod' };

/** Places for the fitter: strips of the same range on one wall are one place (seen from above they overlap). */
function places() {
  var out = [];
  R.exp.runs.forEach(function (r) {
    r.strips.forEach(function (s) {
      var p = out.filter(function (q) { return q.kind === 'wall' && q.from === s.from && q.to === s.to; })[0];
      if (!p) { p = { kind: 'wall', wall: r.wall, from: s.from, to: s.to, items: [] }; out.push(p); }
      p.items.push({ key: r.band + ':' + s.from, band: r.band, gap: s.maxGap, sol: s.solution, len: s.to - s.from });
    });
  });
  out.sort(function (a, b) { return a.from - b.from; });
  var c = R.exp.corners.filter(function (c) { return c.gapAtDepth; })[0];
  if (c) out.push({ kind: 'corner', corner: c, items: [{ key: 'corner', band: 'corner', gap: c.gapAtDepth, top: c.sideTop, sol: 'passe' }] });
  var f = R.exp.floor[0];
  if (f) out.push({ kind: 'floor', floor: f, items: [{ key: 'floor', band: 'floor', gap: f.diff, sol: 'sokla' }] });
  out.forEach(function (p, i) { p.n = i + 1; });
  return out;
}
var PLACES = places();

class Component extends DCLogic {
  constructor(p) { super(p); this.state = { sel: 1, ex: false, choice: {}, pop: null, selRect: null, panel: true, check: true }; }
  renderVals() {
    var self = this, st = this.state, EX = st.ex ? 20 : 1;
    var A = R.walls[0], B = R.walls[1], o = R.exp.runs[0].offset, ow = R.exp.runs[2].offset;
    var prof = function (t) { var p = A.prof; for (var i = 0; i + 1 < p.length; i++) if (t <= p[i + 1][0]) return p[i][1] + (p[i + 1][1] - p[i][1]) * (t - p[i][0]) / (p[i + 1][0] - p[i][0]); return 0; };
    var paths = [], texts = [], hits = [];
    var path = function (d, s, w, f, da, op) { paths.push({ d: d, s: s || 'none', w: w || 0, f: f || 'none', da: da || 'none', op: op == null ? 1 : op }); };
    var text = function (x, y, t, o2) { o2 = o2 || {}; texts.push({ x: Math.round(x), y: Math.round(y), t: t, fs: o2.fs || 64, f: o2.f || '#1C1B19', a: o2.a || 'middle', fw: o2.fw || 500, ff: o2.mono ? "'IBM Plex Mono', monospace" : "'IBM Plex Sans', sans-serif" }); };
    var rect = function (x, y, w, h, f, s, sw, da) { path('M' + P(x, y) + 'h' + Math.round(w) + 'v' + Math.round(h) + 'h' + Math.round(-w) + 'Z', s, sw, f, da); };
    // walls (outer band), A drawn from its profile
    var pts = R.walls.map(function (w) { return w.a; });
    var faceA = '', n = 76;
    for (var i = 0; i <= n; i++) { var t = 3800 * i / n; faceA += (i ? 'L' : 'M') + P(t, -prof(t) * EX); }
    // room fill
    path('M' + P(pts[0][0], pts[0][1]) + 'L' + P(pts[1][0], pts[1][1]) + 'L' + P(pts[2][0], pts[2][1]) + 'L' + P(pts[3][0], pts[3][1]) + 'Z', 'none', 0, '#FFFFFF');
    // wall bands: outer polygon (straight)
    var out = [[-200, 200], [3800 + 200 / Math.cos(1.2 * Math.PI / 180) + 4, 200], [pts[2][0] + 200 * Math.cos(1.2 * Math.PI / 180) + 4, pts[2][1] - 200], [-200, pts[3][1] - 200]];
    path('M' + out.map(function (p) { return P(p[0], p[1]); }).join('L') + 'Z' + 'M' + P(pts[0][0], pts[0][1]) + 'L' + P(pts[3][0], pts[3][1]) + 'L' + P(pts[2][0], pts[2][1]) + 'L' + P(pts[1][0], pts[1][1]) + 'Z', '#5F5A52', 0, '#D8D3C9');
    if (st.ex) path(faceA + 'L3800 200L0 200Z', 'none', 0, '#D8D3C9');
    path(faceA, '#1C1B19', 14);
    // window on C, door on D
    R.openings.forEach(function (op) {
      var w = R.walls.filter(function (x) { return x.id === op.wall; })[0], dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], L = Math.hypot(dx, dy), u = [dx / L, dy / L];
      var a = [w.a[0] + u[0] * op.offset, w.a[1] + u[1] * op.offset], b = [w.a[0] + u[0] * (op.offset + op.width), w.a[1] + u[1] * (op.offset + op.width)];
      if (op.kind === 'window') { path('M' + P(a[0], a[1]) + 'L' + P(b[0], b[1]), '#4A86B8', 60); path('M' + P(a[0], a[1] - 200) + 'L' + P(b[0], b[1] - 200), '#4A86B8', 14); }
      else {
        var nn = [-u[1], u[0]], mx = (a[0] + b[0]) / 2 - 1900, my = (a[1] + b[1]) / 2 + 1600;
        if (mx * nn[0] + my * nn[1] > 0) nn = [-nn[0], -nn[1]];
        var e = [a[0] + nn[0] * op.width, a[1] + nn[1] * op.width], sw = (u[0] * nn[1] - u[1] * nn[0]) > 0 ? 0 : 1;
        path('M' + P(a[0], a[1]) + 'L' + P(b[0], b[1]), '#FFFFFF', 200);
        path('M' + P(a[0], a[1]) + 'L' + P(e[0], e[1]) + 'A' + op.width + ' ' + op.width + ' 0 0 ' + sw + ' ' + P(b[0], b[1]), '#8A8378', 10);
      }
    });
    // units
    var back = o * EX, backW = ow * EX;
    if (st.ex) { var gp = 'M0 ' + (-back); for (var t4 = 0; t4 <= 3800; t4 += 20) gp += 'L' + P(t4, -prof(t4) * EX); path(gp + 'L3800 ' + (-back) + 'Z', 'none', 0, '#E07A45', null, 0.35); }
    UNITS.forEach(function (u) {
      var y0 = -(u.band === 'wall' ? backW : back), d = u.band === 'wall' ? 350 : 600;
      if (u.band === 'wall') rect(u.x + 4, y0 - d, u.w - 8, d, 'none', '#6B4A33', 9, '40 30');
      else {
        rect(u.x + 4, y0 - d, u.w - 8, d, u.band === 'tall' ? '#E7D7BF' : '#F3EBDD', '#6B4A33', 10);
        text(u.x + u.w / 2, y0 - d / 2 + 70, u.id, { fs: 92, fw: 700, f: '#6B4A33' });
        text(u.x + u.w / 2, y0 - d / 2 + 160, u.t, { fs: 62, f: '#6B4A33' });
      }
    });
    // worktop front line
    path('M' + P(0, -(back + 620)) + 'L' + P(3200, -(back + 620)), '#6B4A33', 8, null, '20 20');
    // markers
    PLACES.forEach(function (p) {
      var on = st.sel === p.n, c = on ? '#C2410C' : '#E07A45', bx, by;
      if (p.kind === 'wall') {
        var d = '';
        for (var t = p.from; t <= p.to; t += 20) d += (t === p.from ? 'M' : 'L') + P(t, -prof(t) * EX - 22);
        path(d, c, on ? 54 : 38, null, null, on ? 1 : 0.85);
        bx = (p.from + p.to) / 2; by = 420;
        path('M' + P(bx, 230) + 'L' + P(bx, 330), c, 10);
      } else if (p.kind === 'corner') {
        path('M' + P(3800, -back) + 'L' + P(3800 + 13 * EX, -(back + 600)), c, on ? 46 : 34);
        bx = 4180; by = 300;
      } else {
        path('M' + P(0, -(back + 600) - 70) + 'L' + P(3200 + 600, -(back + 600) - 70), c, on ? 30 : 22, null, '70 50');
        bx = 1900; by = -(back + 600) - 250;
      }
      path('M' + P(bx - 110, by) + 'a110 110 0 1 0 220 0a110 110 0 1 0 -220 0', on ? '#FFFFFF' : 'none', on ? 22 : 0, c);
      text(bx, by + 44, String(p.n), { fs: 128, fw: 700, f: '#FFFFFF' });
      hits.push({ cx: Math.round(bx), cy: Math.round(by), pick: function () { self.setState({ sel: p.n, panel: true }); }, label: 'Mesto ' + p.n });
    });
    // corner angle + wall labels
    text(3800 + 160, -60, '91,2°', { fs: 80, fw: 600, f: '#7C2D0A', a: 'start' });
    text(1900, 760, 'Zid A · 3800', { fs: 76, f: '#5F5A52', mono: true });
    text(3700, -1600, 'B · 3200', { fs: 76, f: '#5F5A52', mono: true, a: 'end' });

    // panel: flatness chart for wall A
    var cw = 268, chh = 120, ymin = -4, ymax = 14, X = function (t) { return 4 + t / 3800 * (cw - 8); }, Y = function (v) { return 8 + (ymax - v) / (ymax - ymin) * (chh - 24); };
    var line = '', gapD = '';
    for (var t2 = 0; t2 <= 3800; t2 += 50) line += (t2 ? 'L' : 'M') + X(t2).toFixed(1) + ' ' + Y(prof(t2)).toFixed(1);
    var sp = PLACES.filter(function (p) { return p.n === st.sel && p.kind === 'wall'; })[0];
    PLACES.filter(function (p) { return p.kind === 'wall'; }).forEach(function (p) {
      var top = p.items[0].band === 'tall' ? R.exp.runs[1].offset : o, d = 'M' + X(p.from).toFixed(1) + ' ' + Y(top).toFixed(1);
      for (var t3 = p.from; t3 <= p.to; t3 += 20) d += 'L' + X(t3).toFixed(1) + ' ' + Y(prof(t3)).toFixed(1);
      d += 'L' + X(p.to).toFixed(1) + ' ' + Y(top).toFixed(1) + 'Z';
      gapD += d;
    });
    var chart = { line: line, gap: gapD, zero: Y(0).toFixed(1), back: Y(o).toFixed(1), selX: sp ? X(sp.from).toFixed(1) : -10, selW: sp ? (X(sp.to) - X(sp.from)).toFixed(1) : 0, hasSel: !!sp };

    var mkSel = function (key, opts, cur, pick) {
      var isOpen = st.pop === key, c = opts.filter(function (o) { return o[0] === cur; })[0] || opts[0];
      var r = st.selRect || { left: 0, top: 0, bottom: 0, width: 200 }, nn = opts.length * 32 + 10, up = r.bottom + nn + 8 > window.innerHeight;
      return { open: isOpen ? 'true' : 'false', isOpen: isOpen, label: c[1],
        box: 'left: ' + r.left + 'px; width: ' + r.width + 'px; ' + (up ? 'top: ' + Math.max(8, r.top - nn - 4) + 'px' : 'top: ' + (r.bottom + 4) + 'px'),
        toggle: function (e) { if (e.stopPropagation) e.stopPropagation(); var b = e.currentTarget.getBoundingClientRect(); self.setState({ pop: isOpen ? null : key, selRect: { left: b.left, top: b.top, bottom: b.bottom, width: b.width } }); },
        key: function (e) { if (e.key === 'Escape' && isOpen) { e.stopPropagation(); self.setState({ pop: null }); } },
        opts: opts.map(function (o) { return { t: o[1], sel: o[0] === cur ? 'true' : 'false', on: o[0] === cur, pick: function () { var ch = Object.assign({}, st.choice); ch[key] = o[0]; self.setState({ pop: null, choice: ch }); } }; }) };
    };
    var solOf = function (it) { return st.choice[it.key] || it.sol; };
    var label = function (it) { var s = solOf(it), o2 = OPTS[it.band].filter(function (x) { return x[0] === s; })[0]; return o2 ? o2[1] : s; };
    var title = function (p) {
      if (p.kind === 'wall') return 'Zid A · ' + p.from + '–' + p.to + ' mm';
      if (p.kind === 'corner') return 'Ugao A/B · ' + f1(p.corner.angle) + '° · zid B nije u vertikali';
      return 'Pod duž zida A · pad ' + f1(p.floor.diff) + ' mm';
    };
    var sub = function (p) {
      if (p.kind === 'wall') return 'zazor do ' + f1(Math.max.apply(null, p.items.map(function (i) { return i.gap; }))) + ' mm · ' + m2(p.to - p.from) + ' m';
      if (p.kind === 'corner') return 'V1 uz zid B: zazor spreda ' + f1(p.corner.gapAtDepth) + ' mm, u vrhu ' + f1(p.corner.sideTop) + ' mm';
      return 'nogice: hod 25 mm — dovoljno';
    };
    var list = PLACES.map(function (p) {
      var on = st.sel === p.n;
      return { n: p.n, title: title(p), sub: sub(p), sel: on ? 'true' : 'false',
        style: on ? 'border-color: #C2410C; background: #FFF6F0' : '',
        chips: p.items.map(function (it) { return { t: (p.kind === 'wall' ? (it.band === 'base' ? 'donji' : it.band === 'wall' ? 'gornji' : 'visoki') + ': ' : '') + label(it), off: solOf(it) === 'nista' }; }).map(function (c) { c.style = c.off ? 'background: #F3F1EC; color: #5F5A52' : 'background: #FBE3D3; color: #7C2D0A'; return c; }),
        pick: function () { self.setState({ sel: p.n, panel: true }); } };
    });
    var P0 = PLACES.filter(function (p) { return p.n === st.sel; })[0];
    var items = P0.items.map(function (it) {
      var s = mkSel(it.key, OPTS[it.band], solOf(it));
      s.band = P0.kind === 'wall' ? BANDN[it.band] + ' · zazor do ' + f1(it.gap) + ' mm' : P0.kind === 'corner' ? 'Rešenje za V1 uz zid B' : 'Sokla ispod donjih elemenata';
      s.sugg = 'Predlog: ' + OPTS[it.band].filter(function (x) { return x[0] === it.sol; })[0][1].toLowerCase() + (P0.kind === 'wall' ? (it.gap <= 4 ? ' (do 4 mm)' : it.gap <= 15 ? ' (4–15 mm)' : ' (15–40 mm)') : '');
      return s;
    });
    // materials for the fitter, from the choices
    var mat = [], sum = function (band, sol) { var l = 0; PLACES.forEach(function (p) { p.items.forEach(function (it) { if (it.band === band && solOf(it) === sol) l += it.len || 0; }); }); return l; };
    var lj = sum('base', 'lajsna'); if (lj) mat.push({ t: 'Zidna lajsna za radnu ploču', q: m2(lj) + ' m → ' + Math.ceil(lj / 3000) + ' × 3 m + 2 kape' });
    var sk = sum('base', 'skrojiti'); if (sk) mat.push({ t: 'Radna ploča: skrojiti po zidu', q: 'naruči dubinu 620 (+11 mm)' });
    var ms = sum('wall', 'maska') + sum('tall', 'maska'); if (ms) mat.push({ t: 'Maska (pokrivna lajsna)', q: m2(ms) + ' m' });
    var sl = 0; PLACES.forEach(function (p) { p.items.forEach(function (it) { if (solOf(it) === 'silikon') sl += it.len || 600; }); });
    if (sl) mat.push({ t: 'Silikon sanitarni', q: Math.max(1, Math.ceil(sl / 6000)) + ' kom' });
    var cs = solOf(PLACES.filter(function (p) { return p.kind === 'corner'; })[0].items[0]);
    if (cs === 'passe') mat.push({ t: 'Passe V1 ↔ zid B', q: '50 → naruči 70, skrojiti' });
    if (cs === 'stranica') mat.push({ t: 'Produžena stranica V1', q: '600 → 620, skrojiti' });
    if (solOf(PLACES.filter(function (p) { return p.kind === 'floor'; })[0].items[0]) === 'sokla') mat.push({ t: 'Sokla zid A', q: 'skrojiti po podu (8 mm)' });
    var active = PLACES.filter(function (p) { return p.items.some(function (it) { return solOf(it) !== 'nista'; }); }).length;
    return {
      paths: paths, texts: texts, hits: hits, list: list, items: items, chart: chart, mat: mat, hasMat: mat.length > 0,
      selTitle: title(P0), selSub: sub(P0), selN: String(P0.n), isWallSel: P0.kind === 'wall', notWallSel: P0.kind !== 'wall',
      selNote: P0.kind === 'corner' ? 'Ugao je 91,2° (tupi): spreda između V1 i zida B ostaje 13 mm, a zid B je u vrhu nagnut 8 mm ka prostoriji (na 2100: 6,5 mm). Element ostaje prav — passe ili stranica se skroje po zidu na licu mesta.'
        : P0.kind === 'floor' ? 'Pod pada 7,6 mm duž donjih elemenata. Nogice (hod 25 mm) to izravnaju; sokla se skroji po podu da ne ostane procep.'
        : 'Elementi stoje na najisturenijem mestu zida (leđa 10,9 mm od prave linije). Gde je zid dalje, ostaje zazor — Kroj predlaže rešenje po veličini zazora, ti biraš.',
      count: String(PLACES.length), activeTxt: active + ' od ' + PLACES.length + ' sa rešenjem',
      exPressed: st.ex ? 'true' : 'false', toggleEx: function () { self.setState({ ex: !st.ex }); },
      panel: st.panel, closePanel: function () { self.setState({ panel: false }); },
      check: st.check, toggleCheck: function () { self.setState({ check: !st.check }); }, checkOpen: st.check ? 'true' : 'false',
      closePop: function () { if (st.pop) self.setState({ pop: null }); }
    };
  }
}
