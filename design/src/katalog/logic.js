function rsd(p) { var s = (p / 100).toFixed(2).split('.'); return s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + s[1]; }
function toItem(a) { return { id: a[0], sec: a[1], sub: a[2], name: a[3], code: a[4], maker: a[5], unit: a[6], price: a[7], sup: a[8], pic: a[9], col: a[10], role: a[11], def: !!a[12], attrs: a[13], arch: false }; }
var SUPN = {}; SUPPLIERS.forEach(function (s) { SUPN[s[0]] = s[2]; });

class Component extends DCLogic {
  constructor(p) {
    super(p);
    var init = (p && p.init) || INIT || {};
    this.state = Object.assign({ sec: 'okov', sub: 'all', q: '', view: 'paleta', chk: {}, sheet: null, imp: 0, impSec: null, pop: null, selRect: null,
      items: ITEMS.map(toItem), toast: null, help: true, flt: 'all', sort: 'naziv', supF: 'all' }, init);
    if (init.sheetId) this.state.sheet = this.openDraft(init.sheetId);
    if (init.newSheet) { this.state.sheet = this.newDraft(init.sec || 'okov'); if (init.sub) this.state.sheet.d.sub = init.sub; }
    if (init.supOpen) this.state.sheet = { mode: 'sup', id: init.supOpen, d: {} };
  }
  openDraft(id) { var it = this.state.items.filter(function (x) { return x.id === id; })[0]; return { mode: 'edit', id: id, d: JSON.parse(JSON.stringify(it)), pics: 2, dirty: false }; }
  newDraft(sec) {
    var sub = (SUBS[sec] || [['', '']])[0][0];
    return { mode: 'new', id: null, d: { id: 'n' + Date.now(), sec: sec, sub: sub, name: '', code: '', maker: '', unit: sec === 'kant' ? 'm' : sec === 'ploce' ? 'ploča' : 'kom', price: 0, sup: '', pic: '', col: '', role: '', def: false, attrs: {}, arch: false }, pics: 0, dirty: false };
  }
  renderVals() {
    var self = this, st = this.state, set = function (o) { self.setState(o); };
    var secMeta = SECTIONS.filter(function (s) { return s[0] === st.sec; })[0];
    var isSup = st.sec === 'dobavljaci', isRules = st.sec === 'pravila';
    // ---- custom Select (shadcn look) ----
    var mkSel = function (key, opts, cur, pick, w) {
      var isOpen = st.pop === key, c = opts.filter(function (o) { return o[0] === cur; })[0] || opts[0];
      var r = st.selRect || { left: 0, top: 0, bottom: 0, width: 200 }, nn = Math.min(opts.length, 8) * 32 + 10, up = r.bottom + nn + 8 > window.innerHeight;
      return { open: isOpen ? 'true' : 'false', isOpen: isOpen, label: c ? c[1] : '', wrap: 'position: relative; ' + (w ? 'width: ' + w + 'px; flex: none' : ''),
        box: 'left: ' + r.left + 'px; width: ' + Math.max(r.width, 180) + 'px; ' + (up ? 'top: ' + Math.max(8, r.top - nn - 4) + 'px' : 'top: ' + (r.bottom + 4) + 'px'),
        toggle: function (e) { if (e && e.stopPropagation) e.stopPropagation(); var b = e.currentTarget.getBoundingClientRect(); set({ pop: isOpen ? null : key, selRect: { left: b.left, top: b.top, bottom: b.bottom, width: b.width } }); },
        key: function (e) { if (e.key === 'Escape' && isOpen) { e.stopPropagation(); set({ pop: null }); } },
        opts: opts.map(function (o) { return { t: o[1], sel: o[0] === cur ? 'true' : 'false', on: o[0] === cur, pick: function (e) { if (e && e.stopPropagation) e.stopPropagation(); self.setState({ pop: null }); pick(o[0]); } }; }) };
    };
    // ---- nav ----
    var counts = {};
    st.items.forEach(function (i) { if (!i.arch) counts[i.sec] = (counts[i.sec] || 0) + 1; });
    counts.dobavljaci = SUPPLIERS.length;
    var nav = SECTIONS.map(function (s) {
      var on = s[0] === st.sec;
      return { t: s[1], n: counts[s[0]] ? String(counts[s[0]]) : '', cur: on ? 'page' : 'false', style: on ? 'background: #E2EFE6; color: #1D4632; font-weight: 600' : '',
        pick: function () { set({ sec: s[0], sub: 'all', q: '', chk: {}, flt: 'all', supF: 'all', sheet: null }); } };
    });
    // ---- list ----
    var q = st.q.trim().toLowerCase();
    var list = st.items.filter(function (i) {
      if (i.sec !== st.sec) return false;
      if (st.flt === 'arch' ? !i.arch : i.arch) return false;
      if (st.flt === 'noprice' && i.price) return false;
      if (st.flt === 'nopic' && i.pic) return false;
      if (st.sub !== 'all' && i.sub !== st.sub) return false;
      if (st.supF !== 'all' && i.sup !== st.supF) return false;
      return !q || (i.name + ' ' + i.code + ' ' + i.maker + ' ' + (SUPN[i.sup] || '')).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return st.sort === 'cena' ? a.price - b.price : st.sort === 'cenaD' ? b.price - a.price : a.name.localeCompare(b.name, 'sr'); });
    var card = function (i) {
      var on = !!st.chk[i.id];
      return { id: i.id, name: i.name, code: i.code, maker: i.maker, meta: [i.code, i.maker].filter(Boolean).join(' · '),
        price: i.price ? rsd(i.price) : '—', unit: '/ ' + i.unit, noPrice: !i.price, sup: SUPN[i.sup] || '', hasSup: !!i.sup,
        pic: PIC(i.pic, i.col), isDef: i.def, roleT: i.role ? ROLES[i.role] : '', hasRole: !!i.role, arch: i.arch,
        chk: on ? 'true' : 'false', chkOn: on, cardStyle: on ? 'border-color: #2E6B4E; box-shadow: 0 0 0 3px rgba(46,107,78,0.25)' : '',
        open: function () { set({ sheet: self.openDraft(i.id), pop: null }); },
        toggle: function (e) { if (e && e.stopPropagation) e.stopPropagation(); var c = Object.assign({}, st.chk); if (c[i.id]) delete c[i.id]; else c[i.id] = 1; set({ chk: c }); },
        priceV: (i.price / 100).toFixed(2).replace('.', ','),
        priceCh: function (e) { var v = Math.round(parseFloat(String(e.target.value).replace(/\./g, '').replace(',', '.')) * 100); if (!isNaN(v)) set({ items: st.items.map(function (x) { return x.id === i.id ? Object.assign({}, x, { price: v }) : x; }) }); },
        subT: ((SUBS[i.sec] || []).filter(function (s) { return s[0] === i.sub; })[0] || ['', ''])[1] };
    };
    var groups = (SUBS[st.sec] || []).filter(function (s) { return st.sub === 'all' || s[0] === st.sub; }).map(function (s) {
      var l = list.filter(function (i) { return i.sub === s[0]; });
      return { t: s[1], n: String(l.length), cards: l.map(card), has: l.length > 0 };
    }).filter(function (g) { return g.has; });
    var rows = list.map(card);
    var chips = [['all', 'Sve']].concat(SUBS[st.sec] || []).map(function (s) {
      var n = s[0] === 'all' ? st.items.filter(function (i) { return i.sec === st.sec && !i.arch; }).length : st.items.filter(function (i) { return i.sec === st.sec && i.sub === s[0] && !i.arch; }).length;
      return { t: s[1], n: String(n), sel: st.sub === s[0] ? 'true' : 'false', pick: function () { set({ sub: s[0] }); } };
    });
    var flts = [['all', 'Aktivni'], ['noprice', 'Bez cene'], ['nopic', 'Bez slike'], ['arch', 'Arhivirano']].map(function (f) { return { t: f[1], sel: st.flt === f[0] ? 'true' : 'false', pick: function () { set({ flt: f[0] }); } }; });
    var supSel = mkSel('supF', [['all', 'Svi dobavljači']].concat(SUPPLIERS.map(function (s) { return [s[0], s[2]]; })), st.supF, function (v) { set({ supF: v }); }, 190);
    var sortSel = mkSel('sort', [['naziv', 'Naziv A–Ž'], ['cena', 'Cena rastuće'], ['cenaD', 'Cena opadajuće']], st.sort, function (v) { set({ sort: v }); }, 160);
    var views = [['paleta', 'Paleta'], ['tabela', 'Tabela']].map(function (v) { return { t: v[1], sel: st.view === v[0] ? 'true' : 'false', pick: function () { set({ view: v[0] }); } }; });
    // roles without a default in this section
    var secRoles = {};
    st.items.forEach(function (i) { if (i.sec === st.sec && i.role) secRoles[i.role] = secRoles[i.role] || i.def; });
    var missing = st.sec === 'repro' ? ['Spojnice radne ploče, silikon'] : [];
    Object.keys(secRoles).forEach(function (r) { if (!secRoles[r]) missing.push(ROLES[r]); });
    var nChk = Object.keys(st.chk).length;
    // ---- suppliers ----
    var sups = SUPPLIERS.filter(function (s) { return !q || (s[2] + ' ' + s[3]).toLowerCase().indexOf(q) >= 0; }).map(function (s) {
      var n = st.items.filter(function (i) { return i.sup === s[0]; }).length;
      return { name: s[2], city: s[3], contact: s[4] + ' · ' + s[6], email: s[5], lead: 'Rok ' + s[7] + ' dana', delivery: 'Dostava: ' + s[8], cats: s[9].map(function (c) { return { t: c }; }), n: n + ' artikala sa cenom',
        logo: s[2].split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2), logoStyle: 'width: 48px; height: 48px; border-radius: 10px; flex: none; display: flex; align-items: center; justify-content: center; font: 700 17px \'IBM Plex Sans\', sans-serif; color: #FFFFFF; background: ' + s[10],
        open: function () { set({ sheet: { mode: 'sup', id: s[0], d: {}, pics: 1 } }); } };
    });
    // ---- sheet ----
    var sh = st.sheet, sv = { has: !!sh && sh.mode !== 'sup', supHas: !!sh && sh.mode === 'sup' };
    if (sv.has) {
      var d = sh.d, upd = function (patch) { var nd = Object.assign({}, d, patch); set({ sheet: Object.assign({}, sh, { d: nd, dirty: true }) }); };
      var updA = function (k, v) { var a = Object.assign({}, d.attrs); a[k] = v; upd({ attrs: a }); };
      var secT = (SECTIONS.filter(function (s) { return s[0] === d.sec; })[0] || ['', ''])[1];
      var fl = FIELDS[d.sec]; if (fl && !Array.isArray(fl)) fl = fl[d.sub] || [];
      sv.title = sh.mode === 'new' ? 'Novi artikal · ' + secT : d.name;
      sv.kicker = sh.mode === 'new' ? 'Dodavanje' : secT + ' · izmena';
      sv.isNew = sh.mode === 'new'; sv.isEdit = sh.mode === 'edit';
      sv.name = d.name; sv.code = d.code; sv.maker = d.maker; sv.priceV = d.price ? (d.price / 100).toFixed(2).replace('.', ',') : '';
      sv.setName = function (e) { upd({ name: e.target.value }); }; sv.setCode = function (e) { upd({ code: e.target.value }); }; sv.setMaker = function (e) { upd({ maker: e.target.value }); };
      sv.setPrice = function (e) { var v = Math.round(parseFloat(String(e.target.value).replace(/\./g, '').replace(',', '.')) * 100); upd({ price: isNaN(v) ? 0 : v }); };
      sv.subSel = mkSel('shSub', SUBS[d.sec] || [['', '—']], d.sub, function (v) { upd({ sub: v, attrs: {} }); });
      sv.unitSel = mkSel('shUnit', UNITS.map(function (u) { return [u, u]; }), d.unit, function (v) { upd({ unit: v }); });
      var roleOpts = [['', '— bez uloge —']].concat(Object.keys(ROLES).map(function (r) { return [r, ROLES[r]]; }));
      sv.roleSel = mkSel('shRole', roleOpts, d.role, function (v) { upd({ role: v }); });
      sv.hasRoleField = d.sec !== 'aparati';
      sv.defOn = d.def ? 'true' : 'false'; sv.defSw = 'width: 40px; height: 22px; border-radius: 11px; border: 0; padding: 2px; cursor: pointer; display: inline-flex; flex: none; ' + (d.def ? 'background: #2E6B4E; justify-content: flex-end' : 'background: #BDB5A6; justify-content: flex-start');
      sv.toggleDef = function () { upd({ def: !d.def }); };
      sv.fields = (fl || []).map(function (f) {
        var v = d.attrs[f[0]] == null ? '' : String(d.attrs[f[0]]);
        var o = { label: f[1], unit: f[3] && typeof f[3] === 'string' ? f[3] : '', hasUnit: typeof f[3] === 'string' && !!f[3], isSel: f[2] === 'sel', isIn: f[2] !== 'sel', v: v, mono: f[2] === 'num' ? 'ui-input ui-num' : 'ui-input', ch: function (e) { updA(f[0], e.target.value); } };
        if (o.isSel) o.sel = mkSel('shF' + f[0], f[3].map(function (x) { return [x, x]; }), v || f[3][0], function (x) { updA(f[0], x); });
        return o;
      });
      sv.hasFields = sv.fields.length > 0;
      sv.pic = PIC(d.pic || (d.sec === 'ploce' ? 'uni' : ''), d.col);
      sv.hasPic = !!d.pic; sv.noPic = !d.pic;
      sv.thumbs = d.pic ? [{ p: PIC(d.pic, d.col), on: 'true', st: 'border: 2px solid #2E6B4E' }, { p: PIC(d.pic, d.col ? shade(d.col, -0.12) : ''), on: 'false', st: 'border: 1px solid #DDD8CE' }] : [];
      sv.isBoard = d.sec === 'ploce' || d.sec === 'kant';
      sv.picHint = d.sec === 'ploce' ? 'Sken dekora — ponavlja se u 3D po stvarnoj veličini.' : d.sec === 'aparati' ? 'Fotografija aparata; 3D model se dodaje ispod.' : 'Fotografija na beloj podlozi — kartica pokazuje ovaj kadar.';
      sv.addPic = function () { upd({ pic: d.sec === 'ploce' ? 'wood' : d.sec === 'kant' ? 'edge' : d.sec === 'okov' ? 'hinge' : 'tube', col: d.col || '#B98E5F' }); };
      sv.supRows = sh.mode === 'edit' && d.sup ? [{ n: SUPN[d.sup], code: d.code, p: rsd(d.price), dt: '15. 11. 2026', use: true, useT: 'koristi se' }].concat(d.sec === 'ploce' || d.sec === 'kant' ? [{ n: d.sup === 's1' ? 'Ploča Plus' : 'Pilana Morava', code: 'PP-' + d.code.split(' ')[0], p: rsd(Math.round(d.price * 1.06)), dt: '02. 11. 2026', use: false, useT: '' }] : []) : [];
      sv.hasSupRows = sv.supRows.length > 0;
      sv.usage = sh.mode === 'edit' && d.role ? 'Podrazumevano za „' + ROLES[d.role] + '“ — koristi se u 4 projekta, 31 elementu.' : sh.mode === 'edit' ? 'Nije u upotrebi.' : '';
      sv.valid = !!(d.name && d.unit && d.price);
      sv.invalid = !sv.valid;
      sv.nameErr = sh.mode === 'new' && sh.tried && !d.name; sv.priceErr = sh.mode === 'new' && sh.tried && !d.price;
      sv.save = function () {
        if (!(d.name && d.unit && d.price)) { set({ sheet: Object.assign({}, sh, { tried: true }) }); return; }
        var items = sh.mode === 'new' ? st.items.concat([d]) : st.items.map(function (x) { return x.id === d.id ? d : x; });
        set({ items: items, sheet: null, toast: sh.mode === 'new' ? 'Dodato: ' + d.name : 'Sačuvano: ' + d.name, undo: st.items });
      };
      sv.dup = function () { var c = JSON.parse(JSON.stringify(d)); c.id = 'n' + Date.now(); c.name = d.name + ' (kopija)'; c.def = false; set({ sheet: { mode: 'new', id: null, d: c, pics: sh.pics, dirty: true } }); };
      sv.askDel = function () { set({ confirmDel: true }); };
    }
    if (sv.supHas) {
      var S = SUPPLIERS.filter(function (s) { return s[0] === sh.id; })[0];
      sv.sName = S[2]; sv.sCity = S[3]; sv.sContact = S[4]; sv.sEmail = S[5]; sv.sPhone = S[6]; sv.sLead = String(S[7]); sv.sDelivery = S[8];
      sv.sLogo = S[2].split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2);
      sv.sLogoStyle = 'width: 72px; height: 72px; border-radius: 14px; flex: none; display: flex; align-items: center; justify-content: center; font: 700 24px \'IBM Plex Sans\', sans-serif; color: #FFFFFF; background: ' + S[10];
      sv.sCats = S[9].map(function (c) { return { t: c }; });
      sv.sItems = st.items.filter(function (i) { return i.sup === S[0]; }).slice(0, 7).map(function (i) { return { n: i.name, code: i.code, p: rsd(i.price) + ' / ' + i.unit, pic: PIC(i.pic, i.col) }; });
      sv.sCount = st.items.filter(function (i) { return i.sup === S[0]; }).length + ' artikala · cene od 15. 11. 2026';
    }
    var closeSheet = function () { if (sh && sh.dirty) set({ confirmClose: true }); else set({ sheet: null, pop: null }); };
    // ---- import ----
    var impSec = st.impSec || (isSup ? 'dobavljaci' : isRules ? 'okov' : st.sec);
    var T = TEMPLATES[impSec] || TEMPLATES.okov;
    var impSecSel = mkSel('impSec', Object.keys(TEMPLATES).map(function (k) { return [k, TEMPLATES[k].title]; }), impSec, function (v) { set({ impSec: v }); });
    var steps = ['Šta uvoziš', 'Fajl', 'Kolone', 'Provera'].map(function (t, i) {
      var n = i + 1, cur = st.imp === n, done = st.imp > n;
      return { t: t, n: String(n), cur: cur ? 'step' : 'false', dotStyle: 'width: 24px; height: 24px; border-radius: 50%; flex: none; display: inline-flex; align-items: center; justify-content: center; font: 600 12px \'IBM Plex Mono\', monospace; ' + (done ? 'background: #8CC5A2; color: #1C1B19' : cur ? 'background: #1F2B24; color: #FFFFFF' : 'border: 1.5px solid #BDB6AA; color: #8A8378'),
        tStyle: 'font-size: 14px; ' + (cur ? 'font-weight: 600; color: #1C1B19' : done ? 'color: #1C1B19' : 'color: #8A8378'), sep: i < 3, done: done, notDone: !done };
    });
    var mapRows = T.cols.map(function (c, i) {
      var head = c.n, skip = i === T.cols.length - 1 && impSec === 'okov';
      return { file: skip ? 'napomena' : head, sel: mkSel('map' + i, [['', '— ne uvozi —']].concat(T.cols.map(function (x) { return [x.n, x.n + (x.req ? ' *' : '')]; })), skip ? '' : head, function () {}), ex: (T.rows[0] || [])[i] || '', auto: skip ? 'nije prepoznato' : 'automatski', autoStyle: skip ? 'color: #7C2D0A' : 'color: #1F5A2A' };
    });
    var checkRows = T.check.map(function (r) {
      return { st: r[0], stStyle: 'font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 999px; white-space: nowrap; ' + (r[0] === 'Novo' ? 'background: #E2EFE6; color: #1D4632' : r[0] === 'Izmena' ? 'background: #FFF4D6; color: #7A5300' : 'background: #FBE3D3; color: #7C2D0A'),
        code: r[1], name: r[2], old: r[3], nw: r[4], note: r[5], err: r[0] === 'Greška', ok: r[0] !== 'Greška', hasOld: !!r[3] };
    });
    var imp = {
      open: st.imp > 0, step1: st.imp === 1, step2: st.imp === 2, step3: st.imp === 3, step4: st.imp === 4, steps: steps,
      secSel: impSecSel, title: T.title, file: T.file, cols: T.cols.map(function (c) { return { n: c.n, req: c.req ? 'da' : '', fmt: c.fmt, ex: c.ex, nStyle: c.req ? 'font-weight: 600' : '' }; }),
      head: T.cols.map(function (c) { return { n: c.n }; }), rows: T.rows.slice(0, 3).map(function (r) { return { c: r.map(function (v) { return { v: v }; }) }; }),
      fname: T.file.replace('.csv', '') + '-decembar.csv', fmeta: T.count + ' redova · UTF-8 · razdvajač ;', mapRows: mapRows, checkRows: checkRows,
      cNew: String(T.counts[0]), cUpd: String(T.counts[1]), cErr: String(T.counts[2]), applyT: 'Uvezi ' + (T.counts[0] + T.counts[1]) + ' ispravnih',
      back: function () { set({ imp: Math.max(1, st.imp - 1), pop: null }); }, next: function () { set({ imp: Math.min(4, st.imp + 1), pop: null }); },
      notFirst: st.imp > 1, notLast: st.imp < 4, last: st.imp === 4, close: function () { set({ imp: 0, pop: null }); },
      apply: function () { set({ imp: 0, toast: 'Uvezeno ' + T.counts[0] + ' novih, izmenjeno ' + T.counts[1] + ', preskočeno ' + T.counts[2] + ' (greške).' }); },
      archOpts: [['keep', 'Ostavi kakvi jesu'], ['arch', 'Arhiviraj']].map(function (o) { return { t: o[1], sel: (st.impArch || 'keep') === o[0] ? 'true' : 'false', pick: function () { set({ impArch: o[0] }); } }; })
    };
    return {
      nav: nav, secTitle: secMeta[1], secText: secMeta[2], secCount: isSup ? String(SUPPLIERS.length) : String(counts[st.sec] || ''),
      isList: !isSup && !isRules, isSup: isSup, isRules: isRules,
      q: st.q, setQ: function (e) { set({ q: e.target.value }); }, qPh: isSup ? 'Traži dobavljača ili mesto' : 'Traži naziv, šifru, proizvođača, dobavljača',
      chips: chips, hasChips: chips.length > 1, flts: flts, supSel: supSel, sortSel: sortSel, views: views,
      paleta: st.view === 'paleta', tabela: st.view === 'tabela', groups: groups, rows: rows, empty: list.length === 0, notEmpty: list.length > 0,
      emptyT: st.q ? 'Nema rezultata za „' + st.q + '“.' : 'Ovde još nema artikala.',
      hasMissing: missing.length > 0 && !isSup && !isRules, missingT: 'Nema podrazumevanog artikla za: ' + missing.join(', ') + ' — obračun ih računa 0.',
      nChk: nChk > 0, chkT: nChk + (nChk === 1 ? ' izabran' : ' izabrano'), clearChk: function () { set({ chk: {} }); },
      allChk: rows.length > 0 && rows.every(function (r) { return st.chk[r.id]; }) ? 'true' : 'false',
      toggleAll: function () { var c = {}; if (!(rows.length > 0 && rows.every(function (r) { return st.chk[r.id]; }))) rows.forEach(function (r) { c[r.id] = 1; }); set({ chk: c }); },
      bulkArch: function () { var ids = st.chk; set({ items: st.items.map(function (x) { return ids[x.id] ? Object.assign({}, x, { arch: true }) : x; }), chk: {}, toast: 'Arhivirano: ' + nChk, undo: st.items }); },
      bulkPct: function () { var ids = st.chk; set({ items: st.items.map(function (x) { return ids[x.id] ? Object.assign({}, x, { price: Math.round(x.price * 1.05) }) : x; }), toast: 'Cena +5 % za ' + nChk + ' artikala', undo: st.items }); },
      add: function () { set({ sheet: isSup ? { mode: 'sup', id: 's1', d: {} } : self.newDraft(st.sec), pop: null }); },
      openImp: function () { set({ imp: 1, impSec: null, pop: null }); },
      sups: sups, sheet: sv, closeSheet: closeSheet,
      confirmClose: !!st.confirmClose, discard: function () { set({ confirmClose: false, sheet: null }); }, keep: function () { set({ confirmClose: false }); },
      confirmDel: !!st.confirmDel, delInUse: !!(sh && sh.d && sh.d.role), delT: sh && sh.d && sh.d.role ? '„' + sh.d.name + '“ se koristi u 4 projekta. Arhiviraj ga umesto brisanja — ostaje u starim projektima, ne nudi se za nove.' : 'Artikal nije u upotrebi i biće obrisan.',
      doArch: function () { var id = sh.d.id; set({ confirmDel: false, sheet: null, items: st.items.map(function (x) { return x.id === id ? Object.assign({}, x, { arch: true }) : x; }), toast: 'Arhivirano: ' + sh.d.name, undo: st.items }); },
      doDel: function () { var id = sh.d.id; set({ confirmDel: false, sheet: null, items: st.items.filter(function (x) { return x.id !== id; }), toast: 'Obrisano: ' + sh.d.name, undo: st.items }); },
      noDel: function () { set({ confirmDel: false }); },
      imp: imp, toast: st.toast, hasToast: !!st.toast, undo: function () { set({ items: st.undo || st.items, toast: null }); }, hideToast: function () { set({ toast: null }); },
      closePop: function () { if (st.pop) set({ pop: null }); },
      helpStr: st.help ? 'true' : 'false', toggleHelp: function () { set({ help: !st.help }); },
      sw: 'width: 44px; height: 26px; border-radius: 13px; border: 0; padding: 3px; cursor: pointer; display: inline-flex; flex: none; ' + (st.help ? 'background: #2E6B4E; justify-content: flex-end' : 'background: #BDB5A6; justify-content: flex-start'),
      knob: 'width: 20px; height: 20px; border-radius: 50%; background: #FFFFFF; box-shadow: 0 1px 2px rgba(0,0,0,0.2)',
      helpClass: st.help ? 'k-helpon' : 'k-helpoff',
      rules: [['Marža', '18', '%'], ['PDV', '20', '%'], ['Otpad ploča', '15', '%']].map(function (r) { return { l: r[0], v: r[1], u: r[2] }; }),
      roundOpts: [['sheet', 'Cela ploča'], ['half', 'Pola ploče'], ['m2', 'Po m²']].map(function (o) { return { t: o[1], sel: o[0] === 'sheet' ? 'true' : 'false', pick: function () {} }; })
    };
  }
}
