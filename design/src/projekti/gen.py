"""Projekti (list of projects): Kartice | Tabela, one total progress per project (user 2026-12-02).
python3 design/src/projekti/gen.py  → design/Projekti.dc.html + design/ProjektiTabela.dc.html"""
import os, re, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'katalog'))
import gen as K  # shared head, header and Select helper of the Katalog references
R = K.R
HDR = K.HDR.replace('<a href="Projekti.dc.html" class="k-top">Projekti</a>', '<a href="Projekti.dc.html" class="k-top" aria-current="page">Projekti</a>')
HDR = re.sub(r'aria-expanded="false" aria-current="page" style="([^"]*?)background: #F3F1EC; color: #1C1B19', lambda m: 'aria-expanded="false" style="' + m.group(1) + 'background: transparent; color: #F3F1EC', HDR)

CSS = '''
.p-card{display:flex;flex-direction:column;gap:14px;background:#FFFFFF;border:1px solid #DDD8CE;border-radius:12px;padding:18px;cursor:pointer;transition:box-shadow .15s,border-color .15s}
.p-card:hover{border-color:#BDB5A6;box-shadow:0 4px 12px rgba(28,27,25,.08)}
.p-bar{flex:1;height:6px;border-radius:3px;background:#EEEAE2;overflow:hidden}
.p-badge{font-size:12px;font-weight:600;padding:2px 9px;border-radius:999px;white-space:nowrap}
.p-tbl{width:100%;border-collapse:collapse;font-size:14px;background:#FFFFFF}
.p-tbl th{font-weight:500;font-size:13px;color:#5F5A52;text-align:left;padding:10px 14px;border-bottom:1px solid #DDD8CE;background:#FAF8F4;white-space:nowrap}
.p-tbl th button{border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
.p-tbl th button:hover{color:#1C1B19}
.p-tbl td{padding:12px 14px;border-bottom:1px solid #EFEBE4;vertical-align:middle}
.p-tbl tbody tr{cursor:pointer}
.p-tbl tbody tr:hover td{background:#FAF8F4}
.p-mono{font-family:'IBM Plex Mono',monospace;font-size:13px}
'''
PERSON = '<svg width="16" height="16" viewBox="0 0 24 24" aria-label="Fizičko lice" role="img" style="flex: none; color: #5F5A52"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"></circle><path d="M4 21c1-4 4-6 8-6s7 2 8 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>'
FIRM = '<svg width="16" height="16" viewBox="0 0 24 24" aria-label="Firma" role="img" style="flex: none; color: #5F5A52"><path d="M4 21V5l8-2v18M12 9h8v12M3 21h18M7.5 8h1M7.5 12h1M7.5 16h1M15.5 13h1M15.5 17h1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>'
WHO = '<sc-if value="{{c.person}}" hint-placeholder-val="{{ true }}">' + PERSON + '</sc-if><sc-if value="{{c.firm}}" hint-placeholder-val="{{ false }}">' + FIRM + '</sc-if>'
BAR = '<div role="progressbar" aria-label="Urađeno" aria-valuemin="0" aria-valuemax="100" aria-valuenow="{{c.pctNum}}" class="p-bar" style="{{c.barWrap}}"><div style="{{c.bar}}"></div></div>'

BODY = '''<div class="{{helpClass}}" style="font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 1000px; display: flex; flex-direction: column" onClick="{{closePop}}">
''' + HDR + '''
<main style="max-width: 1280px; width: 100%; box-sizing: border-box; margin: 0 auto; padding: 28px 24px 40px; display: flex; flex-direction: column; gap: 18px">
  <div style="display: flex; align-items: flex-end; gap: 12px">
    <div style="flex: 1"><h1 style="margin: 0; font-size: 30px">Projekti <span class="p-mono" style="font-size: 16px; color: #8A8378; font-weight: 500">{{total}}</span></h1></div>
    <a href="BrziStart.dc.html" class="ui-btn ui-default">''' + K.PLUS + '''Novi projekat</a>
  </div>
  <section aria-label="Nastavi gde si stao" style="display: flex; align-items: center; gap: 18px; background: #FFFFFF; border: 1px solid #DDD8CE; border-left: 4px solid #2E6B4E; border-radius: 10px; padding: 14px 18px">
    <div style="display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1"><span style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #2E6B4E">Nastavi gde si stao</span>
      <span style="font-size: 16px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{{last.who}}<span style="font-weight: 400; color: #5F5A52; font-size: 14px; margin-left: 8px">{{last.meta}}</span></span></div>
    <div style="display: flex; align-items: center; gap: 10px; width: 220px; flex: none"><div role="progressbar" aria-label="Urađeno" aria-valuemin="0" aria-valuemax="100" aria-valuenow="{{last.pctNum}}" class="p-bar"><div style="{{last.bar}}"></div></div><span class="p-mono" style="font-weight: 600; min-width: 40px; text-align: right">{{last.pct}}</span></div>
    <a href="{{last.href}}" class="ui-btn ui-default" style="flex: none">Nastavi <span aria-hidden="true">→</span></a>
  </section>
  <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap">
    <div role="tablist" aria-label="Filter projekata" class="ui-tabs" style="width: 420px"><sc-for list="{{filters}}" as="f" hint-placeholder-count="4"><button type="button" role="tab" class="ui-tab" aria-selected="{{f.sel}}" aria-checked="{{f.sel}}" onClick="{{f.pick}}">{{f.t}} <span class="p-mono" style="font-size: 11.5px; opacity: .7">{{f.n}}</span></button></sc-for></div>
    <span style="flex: 1"></span>
    <div class="ui-search" style="width: 280px">''' + K.SEARCH + '''<input class="ui-input" type="search" value="{{q}}" onInput="{{setQ}}" placeholder="Traži kupca ili mesto" aria-label="Pretraga projekata"></div>
    ''' + K.sel('sortSel', 'Redosled') + '''
    <div role="radiogroup" aria-label="Prikaz" class="ui-tabs" style="width: 200px"><sc-for list="{{views}}" as="o" hint-placeholder-count="2"><button type="button" role="radio" class="ui-tab" aria-checked="{{o.sel}}" onClick="{{o.pick}}">{{o.t}}</button></sc-for></div>
  </div>
  <sc-if value="{{cardsView}}" hint-placeholder-val="{{ true }}">
  <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 14px">
    <sc-for list="{{list}}" as="c" hint-placeholder-count="6">
    <article class="p-card" aria-label="{{c.who}}" onClick="{{c.open}}">
      <div style="display: flex; align-items: flex-start; gap: 10px">
        <div style="flex: 1; min-width: 0"><h3 style="margin: 0; font-size: 18px; display: flex; align-items: center; gap: 8px; min-width: 0">''' + WHO + '''<span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{c.who}}</span></h3>
          <div style="font-size: 13.5px; color: #5F5A52; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{{c.meta}}</div></div>
        <span class="p-badge" style="{{c.badgeStyle}}">{{c.badge}}</span>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">''' + BAR + '''<span class="p-mono" style="font-weight: 600; min-width: 40px; text-align: right">{{c.pct}}</span></div>
      <div style="display: flex; align-items: center; gap: 10px; border-top: 1px solid #EEEAE2; padding-top: 12px; font-size: 13px; color: #5F5A52">
        <span>{{c.edited}}</span><span style="flex: 1"></span><span class="p-mono" style="font-weight: 600; color: #1C1B19">{{c.value}}</span>
      </div>
    </article>
    </sc-for>
  </div>
  </sc-if>
  <sc-if value="{{tableView}}" hint-placeholder-val="{{ false }}">
  <div style="border: 1px solid #DDD8CE; border-radius: 10px; overflow: hidden">
    <table class="p-tbl">
      <thead><tr>
        <th><button type="button" onClick="{{sortWho}}">Kupac {{arrWho}}</button></th>
        <th>Posao</th><th>Status</th>
        <th style="width: 220px"><button type="button" onClick="{{sortPct}}">Urađeno {{arrPct}}</button></th>
        <th style="text-align: right"><button type="button" onClick="{{sortVal}}">Vrednost {{arrVal}}</button></th>
        <th><button type="button" onClick="{{sortEd}}">Menjano {{arrEd}}</button></th>
        <th style="width: 110px"></th>
      </tr></thead>
      <tbody><sc-for list="{{list}}" as="c" hint-placeholder-count="8"><tr onClick="{{c.open}}">
        <td><span style="display: flex; align-items: center; gap: 8px; font-weight: 600; white-space: nowrap">''' + WHO + '''{{c.who}}</span></td>
        <td style="color: #5F5A52; max-width: 300px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" title="{{c.meta}}">{{c.meta}}</td>
        <td><span class="p-badge" style="{{c.badgeStyle}}">{{c.badge}}</span></td>
        <td><span style="display: flex; align-items: center; gap: 10px">''' + BAR + '''<span class="p-mono" style="font-weight: 600; min-width: 40px; text-align: right">{{c.pct}}</span></span></td>
        <td class="p-mono" style="text-align: right; font-weight: 600; white-space: nowrap">{{c.value}}</td>
        <td style="color: #5F5A52; white-space: nowrap">{{c.editedShort}}</td>
        <td style="text-align: right"><a href="{{c.href}}" class="ui-btn ui-outline ui-sm">{{c.cta}}</a></td>
      </tr></sc-for></tbody>
    </table>
  </div>
  </sc-if>
  <sc-if value="{{empty}}" hint-placeholder-val="{{ false }}"><p style="margin: 0; font-size: 14px; color: #5F5A52">Nema projekata za ovaj filter. <a href="BrziStart.dc.html">Napravi novi projekat</a>.</p></sc-if>
</main>
</div>'''

JS = r'''
// pct = total progress of the project (weighted steps, docs/TOK_PROJEKTA.md); only the total is shown (user 2026-12-02)
var PROJ = [
  { who: 'Marko Petrović', firm: false, job: 'Kuhinja', type: 'ugaona, 3200 × 2400', pct: 59, state: 'run', last: 'Main', edited: 'pre 2 h', ord: 1, value: 486500 },
  { who: 'Nikolić gradnja d.o.o.', firm: true, job: 'Stan Novi Beograd · kuhinja', type: 'sa ostrvom, 4100 × 3000', pct: 91, state: 'sent', last: 'Obracun', edited: 'juče', ord: 2, value: 1124000 },
  { who: 'Dragan Stanković', firm: false, job: 'Vikendica Zlatibor · kuhinja', type: 'prava, 2600', pct: 30, state: 'run', last: 'Pogled3D', edited: 'pre 3 dana', ord: 3, value: 0 },
  { who: 'Jelena Jovanović', firm: false, job: 'Kuhinja', type: 'prava, 3200', pct: 25, state: 'run', last: 'Main', edited: 'pre 5 dana', ord: 4, value: 0 },
  { who: 'Enterijer Ilić d.o.o.', firm: true, job: 'Kuhinja', type: 'U oblik, 2800 × 3000 × 2800', pct: 8, state: 'run', last: 'Main', edited: 'pre 6 dana', ord: 5, value: 0 },
  { who: 'Ana Marković', firm: false, job: 'Kuhinja', type: 'paralelna, 2 × 2400', pct: 100, state: 'done', last: 'Obracun', edited: '12. 11. 2026', ord: 6, value: 642300 },
  { who: 'Milica Đorđević', firm: false, job: 'Stan Vračar · kuhinja', type: 'ugaona, 2800 × 1900', pct: 74, state: 'sent', last: 'Obracun', edited: '10. 11. 2026', ord: 7, value: 398700 },
  { who: 'Hotel Morava d.o.o.', firm: true, job: 'Čajna kuhinja, 3 sobe', type: 'prava, 3 × 1800', pct: 100, state: 'done', last: 'Obracun', edited: '3. 11. 2026', ord: 8, value: 1530000 }
];
function rsd(p) { return Math.round(p).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' RSD'; }
class Component extends DCLogic {
  constructor(p) {
    super(p);
    var v = (INIT && INIT.view) || 'kartice';
    if (!INIT || !INIT.view) { try { v = window.localStorage.getItem('kroj.projView') === 'tabela' ? 'tabela' : 'kartice'; } catch (x) {} }
    this.state = { filter: 'all', q: '', sort: 'edited', dir: 1, view: v, pop: null, selRect: null, help: true };
  }
  renderVals() {
    var self = this, s = this.state, set = function (o) { self.setState(o); };
    var mkSel = function (key, opts, cur, pick, w) {
      var isOpen = s.pop === key, c = opts.filter(function (o) { return o[0] === cur; })[0] || opts[0];
      var r = s.selRect || { left: 0, top: 0, bottom: 0, width: 200 };
      return { open: isOpen ? 'true' : 'false', isOpen: isOpen, label: c[1], wrap: 'position: relative; width: ' + w + 'px; flex: none',
        box: 'left: ' + r.left + 'px; width: ' + Math.max(r.width, 180) + 'px; top: ' + (r.bottom + 4) + 'px',
        toggle: function (e) { if (e && e.stopPropagation) e.stopPropagation(); var b = e.currentTarget.getBoundingClientRect(); set({ pop: isOpen ? null : key, selRect: { left: b.left, top: b.top, bottom: b.bottom, width: b.width } }); },
        key: function (e) { if (e.key === 'Escape' && isOpen) set({ pop: null }); },
        opts: opts.map(function (o) { return { t: o[1], sel: o[0] === cur ? 'true' : 'false', on: o[0] === cur, pick: function (e) { if (e && e.stopPropagation) e.stopPropagation(); set({ pop: null }); pick(o[0]); } }; }) };
    };
    var badge = function (p) { return p.state === 'done' ? ['Završen', 'background: #E4F1E6; color: #1F5A2A'] : p.state === 'sent' ? ['Ponuda poslata', 'background: #FFF4D6; color: #7A5300'] : ['U toku', 'background: #EEF3F0; color: #1D4632']; };
    var q = s.q.trim().toLowerCase();
    var list = PROJ.filter(function (p) {
      if (s.filter !== 'all' && p.state !== s.filter) return false;
      return !q || (p.who + ' ' + p.job + ' ' + p.type).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) {
      var d = s.sort === 'pct' ? b.pct - a.pct : s.sort === 'name' ? a.who.localeCompare(b.who, 'sr') : s.sort === 'value' ? b.value - a.value : a.ord - b.ord;
      return d * s.dir;
    });
    var card = function (p) {
      var b = badge(p), done = p.pct >= 100;
      return { who: p.who, firm: p.firm, person: !p.firm, meta: p.job + ' · ' + p.type, pct: p.pct + ' %', pctNum: String(p.pct),
        bar: 'width: ' + p.pct + '%; height: 100%; border-radius: 3px; background: ' + (done ? '#2F7A3E' : '#2E6B4E'), barWrap: '',
        badge: b[0], badgeStyle: b[1], edited: 'Menjano ' + p.edited, editedShort: p.edited, value: p.value ? rsd(p.value) : '—',
        href: p.last + '.dc.html', cta: done ? 'Otvori' : 'Nastavi', open: function () { try { window.location.href = p.last + '.dc.html'; } catch (x) {} } };
    };
    var L = PROJ[0];
    var cnt = function (f) { return PROJ.filter(function (p) { return f === 'all' || p.state === f; }).length; };
    var sortBy = function (k) { return function (e) { if (e && e.stopPropagation) e.stopPropagation(); set({ sort: k, dir: s.sort === k ? -s.dir : 1 }); }; };
    var arr = function (k) { return s.sort === k ? (s.dir > 0 ? '↓' : '↑') : ''; };
    var on = s.help;
    return {
      total: String(PROJ.length),
      last: { who: L.who, meta: L.job + ' · ' + L.type + ' · menjano ' + L.edited, pct: L.pct + ' %', pctNum: String(L.pct), bar: 'width: ' + L.pct + '%; height: 100%; border-radius: 3px; background: #2E6B4E', href: L.last + '.dc.html' },
      filters: [['all', 'Svi'], ['run', 'U toku'], ['sent', 'Ponuda poslata'], ['done', 'Završeni']].map(function (f) { return { t: f[1], n: String(cnt(f[0])), sel: s.filter === f[0] ? 'true' : 'false', pick: function () { set({ filter: f[0] }); } }; }),
      q: s.q, setQ: function (e) { set({ q: e.target.value }); },
      sortSel: mkSel('sort', [['edited', 'Poslednje menjano'], ['pct', 'Najviše urađeno'], ['name', 'Po kupcu'], ['value', 'Najveća vrednost']], s.sort, function (v) { set({ sort: v, dir: 1 }); }, 200),
      views: [['kartice', 'Kartice'], ['tabela', 'Tabela']].map(function (v) { return { t: v[1], sel: s.view === v[0] ? 'true' : 'false', pick: function () { try { window.localStorage.setItem('kroj.projView', v[0]); } catch (x) {} set({ view: v[0] }); } }; }),
      cardsView: s.view === 'kartice', tableView: s.view === 'tabela',
      list: list.map(card), empty: list.length === 0,
      sortWho: sortBy('name'), sortPct: sortBy('pct'), sortVal: sortBy('value'), sortEd: sortBy('edited'),
      arrWho: arr('name'), arrPct: arr('pct'), arrVal: arr('value'), arrEd: arr('edited'),
      closePop: function () { if (s.pop) set({ pop: null }); },
      helpClass: on ? 'k-helpon' : 'k-helpoff'
    };
  }
}
'''

def page(title, init):
    head = K.HEAD.replace('<title>Prostor — 2D editor</title>', '<title>%s</title>' % title).replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    return (head + K.ACSS + CSS + '</style>\n</helmet>\n' + BODY + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":1000}}\'>\nvar INIT = ' + json.dumps(init) + ';' + JS + '</script>\n</body>\n</html>\n')

if __name__ == '__main__':
    open(R + 'design/Projekti.dc.html', 'w').write(page('Projekti — nastavi gde si stao', {}))
    open(R + 'design/ProjektiTabela.dc.html', 'w').write(page('Projekti — tabela', {'view': 'tabela'}))
    print('ok')
