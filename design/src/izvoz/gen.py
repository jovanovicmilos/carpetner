"""Krojna lista → Podešavanje izvoza (Claude Code request 2026-12-04, docs/CLAUDE_DESIGN_REQUESTS.md "Krojna lista — export settings").
Patches the send box of design/KrojnaLista.dc.html (summary + "Podesi izvoz…" instead of the four checkboxes, order reference)
and writes design/KrojnaListaIzvoz.dc.html (same page, dialog open: 2 of 4 boards, no Boja kanta, no labels).
Numbers = fixtures/kuhinja-petrovic.json expected (sheets, pieces per board, edge per board +10 % rounded up).
python3 design/src/izvoz/gen.py   (base = KrojnaLista.dc.html at commit 82b9b94)"""
import os, re, subprocess, json
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
BASE = subprocess.run(['git', '-C', R, 'show', '82b9b94:design/KrojnaLista.dc.html'], capture_output=True, text=True, check=True).stdout

BOARDS = [  # id, name, use, sheets, pieces, edge 0.8 m, edge 2 m
  ['w18', 'Iverica 18 bela W980', 'korpus', 3, 54, 42, 0],
  ['u708', 'Iverica 18 siva U708', 'fronte', 2, 19, 0, 42],
  ['w16', 'Iverica 16 bela W980', 'fioke', 1, 20, 9, 0],
  ['hdf', 'HDF 3 bela', 'poleđina', 1, 9, 0, 0],
]
SECTIONS = [['parts', 'Delovi po pločama', 'tabele delova, CSV za program pilane'], ['edge', 'Kant za naručivanje', 'metri po debljini i boji'],
            ['tops', 'Radne ploče', '2 komada sa izrezima za sudoperu i ploču'], ['hw', 'Okov i repro materijal', 'poseban fajl, ide okovaru'],
            ['labels', 'Nalepnice', 'QR po delu, za izabrane ploče']]
COLS = [['nr', 'Br.', 0], ['deo', 'Deo', 1], ['el', 'Elementi', 0], ['kom', 'Kom', 1], ['l', 'Dužina', 1], ['w', 'Širina', 1], ['kant', 'Kant', 0], ['boja', 'Boja kanta', 0], ['cut', 'Za sečenje', 0], ['nap', 'Napomena', 0]]

CB = 'width: 18px; height: 18px; accent-color: #2E6B4E; flex: none; margin: 0'
SEND = '''      <p style="margin: -4px 0 0; font-size: 12.5px; color: #BDB6AA">U fajlovima i porukama pilani: <strong style="font-family: 'IBM Plex Mono', monospace; color: #FFFFFF; font-weight: 600">Nalog HASVS8</strong> — bez imena kupca.</p>
      <div style="display: flex; flex-direction: column; gap: 6px">
        <span style="font-size: 13px; color: #D8D3C9">Šta šaljem</span>
        <div style="background: #26352C; border: 1px solid #3A4A40; border-radius: 8px; padding: 10px 12px; display: flex; align-items: flex-start; gap: 10px">
          <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px"><span style="font-size: 14px; color: #FFFFFF">{{sum.main}}</span><span style="font-size: 12.5px; color: #BDB6AA">{{sum.sub}}</span></div>
          <button type="button" onClick="{{openDlg}}" style="flex: none; display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 13.5px; font-weight: 500; min-height: 34px; padding: 0 12px; border-radius: 6px; border: 1px solid #5F5A52; background: transparent; color: #F3F1EC; cursor: pointer"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>Podesi izvoz…</button>
        </div>
      </div>'''

def chk(on, dis, onclick, aria):
    return '<input type="checkbox" aria-label="%s" checked="{{%s}}" disabled="{{%s}}" onChange="{{%s}}" style="%s">' % (aria, on, dis, onclick, CB)

DLG = '''<sc-if value="{{dlg.open}}" hint-placeholder-val="{{ false }}">
<div style="position: fixed; inset: 0; z-index: 80; background: rgba(28,27,25,0.45); display: flex; align-items: flex-start; justify-content: center; padding-top: 48px" onClick="{{dlg.cancel}}">
  <div role="dialog" aria-modal="true" aria-labelledby="izv-t" onClick="{{stop}}" style="width: 760px; max-height: calc(100vh - 96px); overflow-y: auto; background: #FFFFFF; border-radius: 12px; border: 1px solid #DDD8CE; box-shadow: 0 24px 48px -12px rgba(28,27,25,0.35); padding: 24px; display: flex; flex-direction: column; gap: 18px; box-sizing: border-box; color: #1C1B19; font-family: 'IBM Plex Sans', system-ui, sans-serif">
    <div style="display: flex; align-items: flex-start; gap: 12px">
      <div style="flex: 1"><h2 id="izv-t" style="margin: 0; font-size: 18px; font-weight: 600">Podešavanje izvoza</h2><p style="margin: 4px 0 0; font-size: 14px; color: #5F5A52">Šta ide u fajlove za <strong style="font-family: 'IBM Plex Mono', monospace; color: #1C1B19">Nalog HASVS8</strong>. Izbor se čuva uz projekat — sledeće slanje daje iste fajlove.</p></div>
      <button type="button" aria-label="Zatvori" onClick="{{dlg.cancel}}" style="width: 32px; height: 32px; border: 0; border-radius: 6px; background: transparent; color: #5F5A52; font-size: 18px; cursor: pointer">×</button>
    </div>
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; align-items: start">
      <div style="display: flex; flex-direction: column; gap: 18px">
        <fieldset style="border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px">
          <legend style="font-size: 13px; font-weight: 600; margin-bottom: 6px">Sekcije</legend>
          <sc-for list="{{dlg.secs}}" as="x" hint-placeholder-count="5"><label style="display: flex; align-items: flex-start; gap: 10px; padding: 6px 0; cursor: pointer">''' + chk('x.on', 'x.off', 'x.toggle', '{{x.t}}') + '''<span style="display: flex; flex-direction: column; gap: 1px; font-size: 14px">{{x.t}}<span style="font-size: 12.5px; color: #5F5A52">{{x.sub}}</span></span></label></sc-for>
        </fieldset>
        <fieldset style="{{dlg.boardsWrap}}">
          <legend style="font-size: 13px; font-weight: 600; margin-bottom: 6px; display: flex; align-items: center; gap: 10px; width: 100%">Ploče <span style="font-weight: 400; color: #5F5A52">{{dlg.boardCount}}</span><span style="flex: 1"></span><button type="button" onClick="{{dlg.all}}" disabled="{{dlg.boardsOff}}" style="border: 0; background: none; padding: 0; font: inherit; font-size: 13px; color: #2E6B4E; cursor: pointer; text-decoration: underline">Sve</button><button type="button" onClick="{{dlg.none}}" disabled="{{dlg.boardsOff}}" style="border: 0; background: none; padding: 0; font: inherit; font-size: 13px; color: #2E6B4E; cursor: pointer; text-decoration: underline">Nijedna</button></legend>
          <sc-for list="{{dlg.boards}}" as="b" hint-placeholder-count="4"><label style="display: flex; align-items: flex-start; gap: 10px; padding: 6px 0; cursor: pointer">''' + chk('b.on', 'dlg.boardsOff', 'b.toggle', '{{b.t}}') + '''<span style="display: flex; flex-direction: column; gap: 1px; font-size: 14px; flex: 1">{{b.t}}<span style="font-size: 12.5px; color: #5F5A52">{{b.sub}}</span></span></label></sc-for>
          <span style="font-size: 12px; color: #8A8378">Važi za delove, CSV, kant i nalepnice. Radne ploče i okov se biraju gore.</span>
        </fieldset>
      </div>
      <div style="display: flex; flex-direction: column; gap: 18px">
        <fieldset style="{{dlg.colsWrap}}">
          <legend style="font-size: 13px; font-weight: 600; margin-bottom: 6px">Kolone u tabeli delova <span style="font-weight: 400; color: #5F5A52">(PDF i Excel)</span></legend>
          <div style="display: grid; grid-template-columns: 1fr 1fr; column-gap: 12px">
            <sc-for list="{{dlg.cols}}" as="c" hint-placeholder-count="10"><label title="{{c.tip}}" style="display: flex; align-items: center; gap: 10px; min-height: 34px; font-size: 14px; cursor: pointer; color: {{c.color}}">''' + chk('c.on', 'c.fixed', 'c.toggle', '{{c.t}}') + '''{{c.t}}<sc-if value="{{c.isFixed}}" hint-placeholder-val="{{ false }}"><span style="font-size: 11.5px; color: #8A8378">uvek</span></sc-if></label></sc-for>
          </div>
          <p style="margin: 6px 0 0; font-size: 12.5px; color: #5F5A52; line-height: 1.45">Deo, Kom, Dužina i Širina su uvek tu — bez njih pilana ne može da seče. <strong style="color: #1C1B19">CSV za program pilane</strong> uvek ima sve svoje kolone (program ih traži); ovde se menjaju samo PDF i Excel.</p>
          <label style="display: flex; align-items: center; gap: 10px; margin-top: 8px; font-size: 13.5px; cursor: pointer"><input type="checkbox" checked="{{dlg.colsDefault}}" onChange="{{dlg.toggleColsDefault}}" style="''' + CB + '''">Zapamti kolone kao podrazumevane za radionicu</label>
        </fieldset>
        <div style="background: #FAF8F4; border: 1px solid #EEEAE2; border-radius: 8px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px">
          <span style="font-size: 13px; font-weight: 600">Napravićemo</span>
          <sc-for list="{{dlg.files}}" as="f" hint-placeholder-count="3"><span style="display: flex; align-items: baseline; gap: 8px; font-size: 13px"><span style="font-family: 'IBM Plex Mono', monospace; color: #1C1B19">{{f.n}}</span><span style="color: #5F5A52; font-size: 12px">{{f.d}}</span></span></sc-for>
          <sc-if value="{{dlg.hasTot}}" hint-placeholder-val="{{ true }}"><span style="font-size: 12.5px; color: #1D4632; border-top: 1px solid #EEEAE2; padding-top: 8px">{{dlg.tot}}</span></sc-if>
        </div>
      </div>
    </div>
    <div style="display: flex; align-items: center; gap: 8px; border-top: 1px solid #EEEAE2; padding-top: 16px">
      <button type="button" class="ui-btn ui-ghost" onClick="{{dlg.reset}}" style="font: inherit; font-size: 14px; min-height: 36px; padding: 0 12px; border: 0; border-radius: 6px; background: transparent; color: #2E6B4E; cursor: pointer">Vrati podrazumevano</button>
      <span role="status" style="flex: 1; font-size: 13px; color: #B42318; text-align: right">{{dlg.err}}</span>
      <button type="button" onClick="{{dlg.cancel}}" style="font: inherit; font-size: 14px; font-weight: 500; min-height: 36px; padding: 0 14px; border: 1px solid #DDD8CE; border-radius: 6px; background: #FFFFFF; color: #1C1B19; cursor: pointer">Otkaži</button>
      <button type="button" onClick="{{dlg.save}}" disabled="{{dlg.saveOff}}" style="{{dlg.saveStyle}}">Sačuvaj</button>
    </div>
  </div>
</div>
</sc-if>'''

JS = r'''
  izvoz() {
    var self = this, s = this.state, nf = function (v) { return String(v).replace('.', ','); };
    var DEF = { secs: { parts: true, edge: true, tops: true, hw: true, labels: false }, boards: { w18: true, u708: true, w16: true, hdf: true }, cols: { nr: true, deo: true, el: true, kom: true, l: true, w: true, kant: true, boja: true, cut: true, nap: true } };
    var X = s.izv || DEF, D = s.izvDraft || X;
    var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
    var summ = function (c) {
      var nb = BOARDS.filter(function (b) { return c.boards[b[0]]; }).length, on = SECTIONS.filter(function (x) { return c.secs[x[0]]; });
      var main = on.map(function (x) { return x[0] === 'parts' ? 'Delovi (' + (nb === BOARDS.length ? 'sve ploče' : nb + ' od ' + BOARDS.length + ' ploče') + ')' : x[1]; }).join(' · ') || 'Ništa nije izabrano';
      var offC = COLS.filter(function (k) { return !c.cols[k[0]]; }).map(function (k) { return k[1]; });
      var offS = SECTIONS.filter(function (x) { return !c.secs[x[0]]; }).map(function (x) { return x[1].toLowerCase(); });
      var sub = [offS.length ? 'bez: ' + offS.join(', ') : 'sve sekcije', offC.length ? 'bez kolone ' + offC.join(', ') : 'sve kolone'].join(' · ');
      return { main: main, sub: sub };
    };
    var set = function (fn) { var d = clone(D); fn(d); self.setState({ izvDraft: d }); };
    var anySec = SECTIONS.some(function (x) { return D.secs[x[0]]; });
    var useBoards = D.secs.parts || D.secs.edge || D.secs.labels, nb = BOARDS.filter(function (b) { return D.boards[b[0]]; });
    var err = !anySec ? 'Izaberi bar jednu sekciju.' : useBoards && !nb.length ? 'Izaberi bar jednu ploču ili isključi delove, kant i nalepnice.' : '';
    var REF = 'nalog-hasvs8', files = [];
    if (D.secs.parts || D.secs.edge) files.push({ n: 'krojna-lista-' + REF + '.pdf', d: 'PDF za pilanu' }, { n: 'krojna-lista-' + REF + '.xlsx', d: 'Excel' });
    if (D.secs.parts) files.push({ n: 'krojna-lista-' + REF + '.csv', d: 'program pilane, sve kolone' });
    if (D.secs.tops) files.push({ n: 'radne-ploce-' + REF + '.pdf', d: 'izrezi i mere' });
    if (D.secs.hw) files.push({ n: 'okov-' + REF + '.pdf', d: 'okovaru' });
    if (D.secs.labels && nb.length) files.push({ n: 'nalepnice-' + REF + '.pdf', d: nb.reduce(function (a, b) { return a + b[4]; }, 0) + ' nalepnica' });
    if (!files.length) files.push({ n: '—', d: 'ništa nije izabrano' });
    var sh = nb.reduce(function (a, b) { return a + b[3]; }, 0), pc = nb.reduce(function (a, b) { return a + b[4]; }, 0), e8 = nb.reduce(function (a, b) { return a + b[5]; }, 0), e2 = nb.reduce(function (a, b) { return a + b[6]; }, 0);
    var tot = useBoards && nb.length ? 'U fajlovima: ' + sh + (sh === 1 ? ' ploča' : sh < 5 ? ' ploče' : ' ploča') + ' · ' + pc + ' delova' + (D.secs.edge ? ' · kant 0,8: ' + e8 + ' m · 2: ' + e2 + ' m' : '') : '';
    var cancel = function (e) { if (e && e.stopPropagation) e.stopPropagation(); self.setState({ izvOpen: false, izvDraft: null }); };
    return {
      sum: summ(X),
      openDlg: function () { self.setState({ izvOpen: true, izvDraft: clone(X) }); },
      stop: function (e) { if (e && e.stopPropagation) e.stopPropagation(); },
      dlg: { open: !!s.izvOpen, cancel: cancel,
        secs: SECTIONS.map(function (x) { var sub = x[2]; if (x[0] === 'parts') sub = nb.reduce(function (a, b) { return a + b[4]; }, 0) + ' delova · ' + sub; if (x[0] === 'edge') sub = '0,8 mm ' + e8 + ' m · 2 mm ' + e2 + ' m (izabrane ploče)'; return { t: x[1], sub: sub, on: !!D.secs[x[0]], off: false, toggle: function () { set(function (d) { d.secs[x[0]] = !d.secs[x[0]]; }); } }; }),
        boardsWrap: 'border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px' + (useBoards ? '' : '; opacity: 0.5'), boardsOff: !useBoards,
        boardCount: nb.length + ' od ' + BOARDS.length,
        all: function () { set(function (d) { BOARDS.forEach(function (b) { d.boards[b[0]] = true; }); }); }, none: function () { set(function (d) { BOARDS.forEach(function (b) { d.boards[b[0]] = false; }); }); },
        boards: BOARDS.map(function (b) { return { t: b[1] + ' — ' + b[2], sub: b[3] + (b[3] === 1 ? ' ploča' : ' ploče') + ' · ' + b[4] + ' delova' + (b[5] ? ' · kant 0,8: ' + b[5] + ' m' : '') + (b[6] ? ' · kant 2: ' + b[6] + ' m' : ''), on: !!D.boards[b[0]], toggle: function () { set(function (d) { d.boards[b[0]] = !d.boards[b[0]]; }); } }; }),
        colsWrap: 'border: 0; margin: 0; padding: 0; display: flex; flex-direction: column' + (D.secs.parts ? '' : '; opacity: 0.5'),
        cols: COLS.map(function (c) { return { t: c[1], on: c[2] ? true : !!D.cols[c[0]], fixed: !!c[2] || !D.secs.parts, isFixed: !!c[2], tip: c[2] ? 'Bez ove kolone pilana ne može da seče' : '', color: c[2] ? '#5F5A52' : '#1C1B19', toggle: function () { if (!c[2]) set(function (d) { d.cols[c[0]] = !d.cols[c[0]]; }); } }; }),
        colsDefault: !!D.colsDefault, toggleColsDefault: function () { set(function (d) { d.colsDefault = !d.colsDefault; }); },
        files: files, hasTot: !!tot, tot: tot, err: err, saveOff: !!err,
        saveStyle: 'font: inherit; font-size: 14px; font-weight: 500; min-height: 36px; padding: 0 16px; border: 0; border-radius: 6px; background: #2E6B4E; color: #FFFFFF; cursor: pointer' + (err ? '; opacity: 0.5; cursor: not-allowed' : ''),
        reset: function () { self.setState({ izvDraft: clone(DEF) }); },
        save: function () { if (err) return; self.setState({ izv: clone(D), izvOpen: false, izvDraft: null }); } }
    };
  }
'''

def build(open_state):
    s = BASE
    a = s.index('      <fieldset style="border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px">\n        <legend style="font-size: 13px; color: #D8D3C9; margin-bottom: 6px">Šta šaljem</legend>')
    b = s.index('</fieldset>', a) + len('</fieldset>')
    s = s[:a] + SEND + s[b:]
    # dialog right before the end of the page body (</x-dc>)
    i = s.index('</x-dc>'); s = s[:i] + DLG + '\n' + s[i:]
    data = 'var BOARDS = %s;\nvar SECTIONS = %s;\nvar COLS = %s;\nvar IZV_INIT = %s;\n' % (json.dumps(BOARDS, ensure_ascii=False), json.dumps(SECTIONS, ensure_ascii=False), json.dumps(COLS, ensure_ascii=False), open_state)
    s = s.replace('class Component extends DCLogic {', data + 'class Component extends DCLogic {', 1)
    s = s.replace("this.state = { unit: 'mm' };", "this.state = { unit: 'mm' }; if (IZV_INIT) Object.assign(this.state, IZV_INIT);", 1)
    s = s.replace('  renderVals0() {', JS + '  renderVals0() {', 1)
    return s

if __name__ == '__main__':
    for name, init, title in [('KrojnaLista', 'null', None),
        ('KrojnaListaIzvoz', "{ izv: { secs: { parts: true, edge: true, tops: true, hw: true, labels: false }, boards: { w18: true, u708: true, w16: true, hdf: true }, cols: { nr: true, deo: true, el: true, kom: true, l: true, w: true, kant: true, boja: true, cut: true, nap: true } }, izvOpen: true, izvDraft: { secs: { parts: true, edge: true, tops: false, hw: false, labels: true }, boards: { w18: true, u708: true, w16: false, hdf: false }, cols: { nr: true, deo: true, el: true, kom: true, l: true, w: true, kant: true, boja: false, cut: true, nap: true } } }", 'Podešavanje izvoza'),
        ('KrojnaListaIzvozPrazno', "{ izvOpen: true, izvDraft: { secs: { parts: false, edge: false, tops: false, hw: false, labels: false }, boards: { w18: true, u708: true, w16: true, hdf: true }, cols: { nr: true, deo: true, el: true, kom: true, l: true, w: true, kant: true, boja: true, cut: true, nap: true } } }", 'Izvoz: ništa izabrano')]:
        s = build(init)
        s = s.replace('return Object.assign(this.renderVals0(), this.unitVals(),', 'return Object.assign(this.renderVals0(), this.unitVals(), this.izvoz(),', 1)
        assert 'this.izvoz()' in s
        if title: s = s.replace('<title>', '<title>' + title + ' · ', 1)
        open(R + 'design/%s.dc.html' % name, 'w').write(s)
    print('ok')
