"""Board ProjekatNaziv: renaming a project and its customer (user 2026-12-04: the popup saves by itself, has no Sačuvaj, and
nothing shows the name can be changed; also from Projekti, with an edit icon; no empty name).
Interactive: header pencil → popover; Projekti card pencil → dialog; same form, Otkaži / Sačuvaj, nothing saved before Sačuvaj.
python3 design/src/projekti/naziv.py → design/ProjekatNaziv.dc.html"""
import os, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')) + '/'
sys.path.insert(0, R + 'design/src/katalog'); import gen as K

PEN = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>'
TRASH = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>'
LOGO = '<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><path d="M11.2 25.4c1.3-.5 2-1.8 2.1-3.8l.1-4.3h1.2l.1 4.3c.1 2 .8 3.3 2.1 3.8z" fill="#C49A6C"></path><circle cx="14" cy="10" r="7" fill="#8CC5A2"></circle></svg>'

CSS = '''.n-pen{position:relative;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;border-radius:6px;background:transparent;color:#BDB6AA;cursor:pointer;flex:none}
.n-pen:hover,.n-pen[aria-expanded="true"]{background:rgba(255,255,255,.12);color:#FFFFFF}
.n-pen.n-lt{color:#5F5A52}.n-pen.n-lt:hover{background:#F3F1EC;color:#1C1B19}.n-pen.n-del:hover{color:#B42318}
.n-pen[data-tip]:hover::after,.n-pen.n-show::after{content:attr(data-tip);position:absolute;left:50%;top:calc(100% + 7px);transform:translateX(-50%);background:#1C1B19;color:#FAF8F4;font:400 12px/1.3 'IBM Plex Sans',sans-serif;padding:6px 10px;border-radius:6px;white-space:nowrap;z-index:90;pointer-events:none}
.n-name{border:0;background:transparent;padding:0;font:inherit;color:inherit;cursor:pointer;text-align:left;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.n-name:hover strong{text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(255,255,255,.5)}
.n-err{border-color:#B42318 !important;box-shadow:0 0 0 3px rgba(180,35,24,.12) !important}
.n-pop{position:absolute;z-index:60;width:340px;background:#FFFFFF;border:1px solid #DDD8CE;border-radius:12px;box-shadow:0 12px 28px -6px rgba(28,27,25,.22),0 2px 6px rgba(28,27,25,.08);padding:16px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;color:#1C1B19}
'''

FORM = '''<sc-if value="{{f.isOpen}}" hint-placeholder-val="{{ false }}">
  <div class="n-pop" role="dialog" aria-label="Uredi projekat" style="{{f.box}}" onClick="{{stop}}">
    <strong style="font-size: 16px">{{f.title}}</strong>
    <label style="display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 500">Naziv projekta <span style="font-weight: 400; color: #5F5A52; font-size: 12px">obavezno</span>
      <input type="text" class="{{f.nameCls}}" value="{{f.name}}" onInput="{{f.setName}}" onKeyDown="{{f.key}}" placeholder="npr. Kuhinja Petrović" maxLength="80" aria-invalid="{{f.nameBad}}">
      <sc-if value="{{f.showErr}}" hint-placeholder-val="{{ false }}"><span role="alert" style="font-size: 12.5px; color: #B42318; font-weight: 400">{{f.err}}</span></sc-if>
      <sc-if value="{{f.showCount}}" hint-placeholder-val="{{ false }}"><span style="font-size: 12px; color: #8A8378; font-weight: 400; align-self: flex-end">{{f.count}}</span></sc-if>
    </label>
    <label style="display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 500">Kupac <span style="font-weight: 400; color: #5F5A52; font-size: 12px">ime i prezime ili naziv firme — može i kasnije</span>
      <input type="text" class="ui-input" value="{{f.cust}}" onInput="{{f.setCust}}" onKeyDown="{{f.key}}" placeholder="npr. Marko Petrović" maxLength="80">
    </label>
    <sc-if value="{{f.hasCust}}" hint-placeholder-val="{{ true }}"><div role="radiogroup" aria-label="Kupac je" class="ui-tabs"><button type="button" role="radio" class="ui-tab" aria-checked="{{f.personSel}}" onClick="{{f.setPerson}}">Fizičko lice</button><button type="button" role="radio" class="ui-tab" aria-checked="{{f.firmSel}}" onClick="{{f.setFirm}}">Firma</button></div></sc-if>
    <sc-if value="{{f.dup}}" hint-placeholder-val="{{ false }}"><span style="font-size: 12.5px; color: #7A5300; background: #FFF4D6; border-radius: 6px; padding: 6px 9px">Već postoji projekat sa ovim nazivom — može, ali ih je lakše razlikovati po kupcu.</span></sc-if>
    <div style="display: flex; align-items: center; gap: 8px; padding-top: 4px; border-top: 1px solid #EEEAE2">
      <span style="flex: 1; font-size: 12px; color: #8A8378">{{f.hint}}</span>
      <button type="button" class="ui-btn ui-outline" onClick="{{f.cancel}}">Otkaži</button>
      <button type="button" class="ui-btn ui-default" disabled="{{f.saveOff}}" onClick="{{f.save}}">Sačuvaj</button>
    </div>
  </div>
</sc-if>'''

BODY = '''<div style="font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1C1B19; background: #F3F1EC; min-height: 900px; position: relative" onClick="{{closeAll}}">
<header style="height: 56px; background: #1F2B24; color: #FFFFFF; display: flex; align-items: center; gap: 18px; padding: 0 16px">
  <span style="display: flex; align-items: center; gap: 10px; flex: none">''' + LOGO + '''<span style="font-weight: 700; font-size: 18px">Kroj</span></span>
  <div style="display: flex; flex-direction: column; min-width: 0; line-height: 1.3">
    <span style="display: flex; align-items: center; gap: 4px; min-width: 0">
      <button type="button" class="n-name" onClick="{{openHdr}}" aria-label="Uredi naziv projekta i kupca" style="font-size: 14px; color: #D8D3C9">Projekat: <strong style="color: #FFFFFF; font-weight: 600">{{saved.name}}</strong><span style="color: #BDB6AA"> · {{saved.custShow}}</span></button>
      <button type="button" class="{{hdrPenCls}}" aria-label="Uredi naziv i kupca" aria-expanded="{{hdrOpen}}" data-tip="Uredi naziv i kupca" onClick="{{openHdr}}">''' + PEN + '''</button>
    </span>
    <span style="font-size: 12px; color: #BDB6AA"><strong style="color: #8CC5A2; font-weight: 600">59 % urađeno</strong> · sledeće: potvrdi 4 elementa</span>
  </div>
  <span style="flex: 1; text-align: center; font-size: 13px; color: #8A9A90">Prostor › Nacrti › 3D › Elementi › Krojna lista › Ponuda</span>
  <sc-if value="{{savedMsg}}" hint-placeholder-val="{{ false }}"><span role="status" style="font-size: 13px; color: #8CC5A2">✓ Sačuvano</span></sc-if>
</header>
''' + FORM.replace('{{f.', '{{h.') + '''
<div style="padding: 24px 32px; display: grid; grid-template-columns: 380px 1fr; gap: 32px; align-items: start">
  <section style="display: flex; flex-direction: column; gap: 10px">
    <span style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #5F5A52">Projekti → kartica</span>
    <article class="ui-card" aria-label="{{saved.who}}" style="padding: 16px 18px; display: flex; flex-direction: column; gap: 10px; position: relative">
      <div style="display: flex; align-items: flex-start; gap: 6px">
        <div style="flex: 1; min-width: 0"><h3 style="margin: 0; font-size: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{saved.who}}</h3><div style="font-size: 13.5px; color: #5F5A52; margin-top: 2px">{{saved.sub}}</div></div>
        <button type="button" class="n-pen n-lt" aria-label="Uredi naziv i kupca" data-tip="Uredi naziv i kupca" onClick="{{openCard}}">''' + PEN + '''</button>
        <button type="button" class="n-pen n-lt n-del" aria-label="Obriši projekat" data-tip="Obriši projekat">''' + TRASH + '''</button>
      </div>
      <div style="height: 6px; border-radius: 3px; background: #EEEAE2"><div style="width: 59%; height: 100%; border-radius: 3px; background: #2E6B4E"></div></div>
      <div style="display: flex; justify-content: space-between; font-size: 13px; color: #5F5A52"><span>59 % · u izradi</span><span>pre 2 h</span></div>
    </article>
    <span style="font-size: 12px; color: #8A8378">Isto u Tabeli: olovka levo od kante u poslednjoj koloni. Klik na karticu i dalje otvara projekat; olovka i kanta ga ne otvaraju.</span>
  </section>
  <section style="display: flex; flex-direction: column; gap: 10px; max-width: 560px">
    <span style="font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #5F5A52">Pravila (isto u zaglavlju i na Projektima)</span>
    <ul style="margin: 0; padding-left: 18px; font-size: 13.5px; line-height: 1.6; color: #3A3732">
      <li>Ništa se ne čuva dok se ne klikne <strong>Sačuvaj</strong> (ili Enter). Otkaži, Esc ili klik van prozora odbacuju izmene.</li>
      <li><strong>Sačuvaj</strong> je isključen dok nema izmene ili dok naziv nije ispravan.</li>
      <li>Naziv projekta je obavezan: razmaci na početku i kraju se brišu, prazan naziv nije dozvoljen („Upiši naziv projekta.“), najviše 80 znakova (brojač od 60).</li>
      <li>Kupac nije obavezan; i on se čisti od razmaka. „Fizičko lice / Firma“ se vidi tek kad je kupac upisan.</li>
      <li>Isti naziv kao drugi projekat: samo upozorenje, ne blokira.</li>
      <li>Posle čuvanja: „✓ Sačuvano“ kratko u zaglavlju; ime se menja svuda (Projekti, ponuda, PDF).</li>
    </ul>
  </section>
</div>
<sc-if value="{{c.isOpen}}" hint-placeholder-val="{{ false }}"><div aria-hidden="true" style="position: absolute; inset: 0; background: rgba(28,27,25,0.35); z-index: 55"></div></sc-if>
''' + FORM.replace('{{f.', '{{c.') + '''
</div>'''

JS = r'''
var INIT = null;
var OTHER = ['Kuhinja', 'Stan Novi Beograd · kuhinja', 'Vikendica Zlatibor · kuhinja'];
class Component extends DCLogic {
  constructor(p) { super(p); this.state = { saved: { name: 'Kuhinja Petrović — ugaona (L)', cust: 'Marko Petrović', kind: 'person' }, open: null, d: null, rect: null, touched: false, savedMsg: false }; if (INIT) Object.assign(this.state, INIT); }
  renderVals() {
    var self = this, s = this.state, S = s.saved;
    var start = function (where, e) { if (e && e.stopPropagation) e.stopPropagation(); var b = e.currentTarget.getBoundingClientRect(), root = e.currentTarget.closest('[data-dc-root]') || document.body; self.setState({ open: where, d: { name: S.name, cust: S.cust, kind: S.kind }, rect: { left: b.left, bottom: b.bottom }, touched: false, savedMsg: false }); };
    var form = function (where) {
      var D = s.d || S, isOpen = s.open === where, nm = D.name.trim(), cu = D.cust.trim();
      var bad = nm === '', changed = nm !== S.name || cu !== S.cust || D.kind !== S.kind;
      var save = function (e) { if (e && e.stopPropagation) e.stopPropagation(); if (bad || !changed) return; self.setState({ saved: { name: nm.replace(/\s+/g, ' '), cust: cu.replace(/\s+/g, ' '), kind: D.kind }, open: null, d: null, savedMsg: true }); };
      var cancel = function (e) { if (e && e.stopPropagation) e.stopPropagation(); self.setState({ open: null, d: null }); };
      var r = s.rect || { left: 0, bottom: 0 };
      return { isOpen: isOpen, title: where === 'c' ? 'Uredi projekat' : 'Projekat',
        box: where === 'c' ? 'left: 50%; top: 140px; transform: translateX(-50%); width: 400px' : 'left: ' + Math.max(8, r.left - 200) + 'px; top: ' + (r.bottom + 6) + 'px',
        name: D.name, cust: D.cust, nameBad: bad ? 'true' : 'false', nameCls: 'ui-input' + (bad && s.touched ? ' n-err' : ''),
        showErr: bad && s.touched, err: 'Upiši naziv projekta.', showCount: D.name.length >= 60, count: D.name.length + ' / 80',
        hasCust: cu !== '', personSel: D.kind === 'person' ? 'true' : 'false', firmSel: D.kind === 'company' ? 'true' : 'false',
        setPerson: function (e) { e.stopPropagation(); self.setState({ d: Object.assign({}, D, { kind: 'person' }) }); }, setFirm: function (e) { e.stopPropagation(); self.setState({ d: Object.assign({}, D, { kind: 'company' }) }); },
        dup: OTHER.indexOf(nm) >= 0, hint: bad ? '' : changed ? 'Nesačuvane izmene' : 'Nema izmena',
        setName: function (e) { self.setState({ d: Object.assign({}, D, { name: e.target.value }), touched: true }); },
        setCust: function (e) { self.setState({ d: Object.assign({}, D, { cust: e.target.value }) }); },
        key: function (e) { if (e.key === 'Enter') save(e); if (e.key === 'Escape') cancel(e); },
        saveOff: bad || !changed, save: save, cancel: cancel };
    };
    var custShow = S.cust || 'bez kupca';
    return { saved: { name: S.name, custShow: custShow, who: S.cust || S.name, sub: S.cust ? S.name + ' · ugaona, 3200 × 2400' : 'ugaona, 3200 × 2400' },
      h: form('h'), c: form('c'), hdrOpen: s.open === 'h' ? 'true' : 'false', hdrPenCls: 'n-pen' + (s.open ? '' : ' n-show'), savedMsg: s.savedMsg,
      openHdr: function (e) { start('h', e); }, openCard: function (e) { start('c', e); },
      stop: function (e) { if (e && e.stopPropagation) e.stopPropagation(); },
      closeAll: function () { if (s.open) self.setState({ open: null, d: null }); } };
  }
}
'''

def page():
    head = K.HEAD.replace('<title>Prostor — 2D editor</title>', '<title>Naziv projekta i kupac — izmena</title>').replace('body{margin:0;background:#F3F1EC;overflow:hidden}', 'body{margin:0;background:#F3F1EC}')
    return head + K.ACSS + CSS + '</style>\n</helmet>\n' + BODY + '\n</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":1440,"height":900}}\'>\n' + JS + '</script>\n</body>\n</html>\n'

VARS = {
  'ProjekatNaziv': ("{ open: 'h', d: { name: 'Kuhinja Petrović — ugaona (L), 2. varijanta', cust: 'Marko Petrović', kind: 'person' }, rect: { left: 330, bottom: 34 }, touched: true }", 'Zaglavlje: izmena, Sačuvaj uključen'),
  'ProjekatNazivPrazan': ("{ open: 'c', d: { name: '   ', cust: 'Marko Petrović', kind: 'person' }, touched: true }", 'Projekti: prazan naziv'),
  'ProjekatNazivOlovka': ("null", 'Olovka i tooltip'),
}
if __name__ == '__main__':
    base = page()
    for n, (init, t) in VARS.items():
        open(R + 'design/%s.dc.html' % n, 'w').write(base.replace('var INIT = null;', 'var INIT = %s;' % init).replace('<title>', '<title>' + t + ' · ', 1))
    print('ok')
