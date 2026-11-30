// Example catalogue of the reference (docs/ADMIN_KATALOG.md). Prices in para. Pictures are drawn (PIC kinds), the app shows uploads.
var SECTIONS = [
  ['ploce', 'Ploče', 'Iverica, MDF, HDF, fronte i radne ploče. Slika je sken dekora — ista ide u 3D.'],
  ['kant', 'Kant', 'ABS / PVC kant po debljini i dekoru. Cena po metru.'],
  ['okov', 'Okov', 'Šarke, vođice, nogice, ručke, mehanizmi. Podrazumevani artikal svake uloge ulazi u obračun.'],
  ['repro', 'Repro materijal', 'Šrafovi, tiplovi, silikon, lajsne — ono što se troši na montaži.'],
  ['aparati', 'Aparati', 'Ugradni aparati: mere za nišu, 3D model, cena ako je prodaješ.'],
  ['usluge', 'Usluge i rad', 'Sečenje, kantovanje, izrada, montaža, prevoz.'],
  ['dobavljaci', 'Dobavljači', 'Pilane i prodavci: kontakt, rok, dostava i njihove cene.'],
  ['pravila', 'Pravila cene', 'Marža, PDV, otpad i zaokruživanje ploča.']
];
var SUBS = {
  ploce: [['iverica', 'Iverica'], ['fronta', 'Fronte'], ['radna', 'Radne ploče'], ['ledja', 'Leđa (HDF)']],
  kant: [['08', 'Kant 0,8 mm'], ['2', 'Kant 2 mm']],
  okov: [['sarka', 'Šarke'], ['vodjica', 'Vođice'], ['nogica', 'Nogice'], ['rucka', 'Ručke'], ['mehanizam', 'Mehanizmi'], ['vesaljka', 'Vešaljke i nosači']],
  repro: [['spoj', 'Spojni'], ['montaza', 'Montaža']],
  aparati: [['rerna', 'Rerne i ploče'], ['hladjenje', 'Hlađenje'], ['ostalo', 'Ostalo']],
  usluge: [['pilana', 'Pilana'], ['rad', 'Rad']],
  dobavljaci: [['pilana', 'Pilane'], ['okov', 'Okov i repro']]
};
var ROLES = {
  hingeSet: 'Šarka (komplet)', drawerKit: 'Klizači za fioku', leg: 'Nogica', handle: 'Ručka', liftKit: 'Mehanizam kip krila', pusher: 'Potiskivač',
  hanger: 'Vešaljka za gornji', shelfPin: 'Nosač police', plinthClip: 'Klipsa za soklu', fastenersLump: 'Spojni materijal (paušal)', wallStripPerM: 'Zidna lajsna',
  worktopFittingsLump: 'Spojnice radne ploče, silikon', sinkPad: 'Podloga za sudoperu', cuttingPerM: 'Sečenje', edge08: 'Kant 0,8', edge2: 'Kant 2',
  perElement: 'Izrada po elementu', installDay: 'Montaža (dan)', worktopPiece: 'Radna ploča (komad)'
};
// [id, section, sub, name, code, maker, unit, price (para), supplier, pic kind, colour, role, isDefault, attrs]
var ITEMS = [
  ['p1', 'ploce', 'iverica', 'Iverica 18 Platinasto bela', 'W980 ST2', 'EGGER', 'ploča', 695000, 's1', 'uni', '#F5F5F1', '', 0, { debljina: 18, format: '2800 × 2070', povrsina: 'ST2', sara: 'ne' }],
  ['p2', 'ploce', 'iverica', 'Iverica 18 Svetlo siva', 'U708 ST9', 'EGGER', 'ploča', 890000, 's1', 'uni', '#D1CDCA', '', 0, { debljina: 18, format: '2800 × 2070', povrsina: 'ST9', sara: 'ne' }],
  ['p3', 'ploce', 'iverica', 'Iverica 18 Hrast Bardolino prirodni', 'H1145 ST10', 'EGGER', 'ploča', 840000, 's1', 'wood', '#B98E5F', '', 0, { debljina: 18, format: '2800 × 2070', povrsina: 'ST10', sara: 'da' }],
  ['p4', 'ploce', 'iverica', 'Iverica 18 Kosmos siva', 'U899 ST9', 'EGGER', 'ploča', 910000, 's3', 'uni', '#3C3835', '', 0, { debljina: 18, format: '2800 × 2070', povrsina: 'ST9', sara: 'ne' }],
  ['p5', 'ploce', 'fronta', 'Fronta 18 Maslinasta mat', 'K522 SU', 'Kronospan', 'ploča', 1240000, 's3', 'uni', '#6E7552', '', 0, { debljina: 18, format: '2800 × 2070', povrsina: 'SU (mat)', sara: 'ne' }],
  ['p6', 'ploce', 'fronta', 'Fronta 18 Orah Lincoln', 'K005 PW', 'Kronospan', 'ploča', 1180000, 's3', 'wood', '#7A5638', '', 0, { debljina: 18, format: '2800 × 2070', povrsina: 'PW', sara: 'da' }],
  ['p7', 'ploce', 'radna', 'Radna ploča 38 Hrast', 'K360 RT', 'Kronospan', 'komad', 1450000, 's3', 'wood', '#9A6B43', 'worktopPiece', 1, { debljina: 38, format: '4100 × 600', povrsina: 'RT', sara: 'da' }],
  ['p8', 'ploce', 'radna', 'Radna ploča 38 Beton', 'F186 ST9', 'EGGER', 'komad', 1650000, 's1', 'stone', '#A9A59E', '', 0, { debljina: 38, format: '4100 × 600', povrsina: 'ST9', sara: 'ne' }],
  ['p9', 'ploce', 'radna', 'Radna ploča 38 Crni granit', 'K203 PE', 'Kronospan', 'komad', 1950000, 's3', 'stone', '#2B2A28', '', 0, { debljina: 38, format: '4100 × 600', povrsina: 'PE', sara: 'ne' }],
  ['p10', 'ploce', 'ledja', 'HDF 3 bela', 'HDF3-B', 'Kronospan', 'ploča', 165000, 's3', 'uni', '#F4F4F0', '', 0, { debljina: 3, format: '2800 × 2070', povrsina: '—', sara: 'ne' }],
  ['k1', 'kant', '08', 'ABS 0,8 × 22 Platinasto bela', 'W980', 'REHAU', 'm', 2800, 's1', 'edge', '#F5F5F1', 'edge08', 1, { debljina: 0.8, sirina: 22, materijal: 'ABS' }],
  ['k2', 'kant', '08', 'ABS 0,8 × 22 Svetlo siva', 'U708', 'REHAU', 'm', 3100, 's1', 'edge', '#D1CDCA', '', 0, { debljina: 0.8, sirina: 22, materijal: 'ABS' }],
  ['k3', 'kant', '2', 'ABS 2 × 22 Platinasto bela', 'W980', 'REHAU', 'm', 6200, 's1', 'edge', '#F5F5F1', 'edge2', 1, { debljina: 2, sirina: 22, materijal: 'ABS' }],
  ['k4', 'kant', '2', 'ABS 2 × 22 Hrast Bardolino', 'H1145', 'EGGER', 'm', 7900, 's1', 'edgeWood', '#B98E5F', '', 0, { debljina: 2, sirina: 22, materijal: 'ABS' }],
  ['k5', 'kant', '2', 'ABS 2 × 22 Maslinasta', 'K522', 'Kronospan', 'm', 8400, 's3', 'edge', '#6E7552', '', 0, { debljina: 2, sirina: 22, materijal: 'ABS' }],
  ['o1', 'okov', 'sarka', 'Šarka CLIP top BLUMOTION 110° na rub', '71B3550', 'Blum', 'komplet', 69000, 's2', 'hinge', '', 'hingeSet', 1, { ugao: '110°', tip: 'na rub', usporivac: 'da', fronta: '16–24 mm' }],
  ['o2', 'okov', 'sarka', 'Šarka CLIP top 110° polunaleganje', '71B3650', 'Blum', 'komplet', 71000, 's2', 'hinge', '', '', 0, { ugao: '110°', tip: 'polunaleganje', usporivac: 'da', fronta: '16–24 mm' }],
  ['o3', 'okov', 'sarka', 'Šarka Sensys 110° bez usporivača (TIP-ON)', '9071205', 'Hettich', 'komplet', 54000, 's2', 'hinge', '', '', 0, { ugao: '110°', tip: 'na rub', usporivac: 'ne', fronta: '15–25 mm' }],
  ['o4', 'okov', 'vodjica', 'Klizači Versalite H45 500 soft close', 'PB-H45-500', 'GTV', 'par', 145000, 's2', 'slide', '', 'drawerKit', 1, { duzina: 500, nosivost: '30 kg', izvlacenje: 'potpuno', zatvaranje: 'soft close' }],
  ['o5', 'okov', 'vodjica', 'Tandembox antaro 500 komplet', '378M5002SA', 'Blum', 'par', 590000, 's2', 'drawer', '', '', 0, { duzina: 500, nosivost: '30 kg', izvlacenje: 'potpuno', zatvaranje: 'BLUMOTION' }],
  ['o6', 'okov', 'nogica', 'Nogica 100 mm podesiva', 'NG-100', 'GTV', 'kom', 4500, 's2', 'leg', '', 'leg', 1, { visina: 100, hod: '25 mm' }],
  ['o7', 'okov', 'nogica', 'Nogica 150 mm podesiva', 'NG-150', 'GTV', 'kom', 5800, 's2', 'leg', '', '', 0, { visina: 150, hod: '30 mm' }],
  ['o8', 'okov', 'rucka', 'Ručka šipka 128 crna mat', 'UA-128-CR', 'Viefe', 'kom', 32000, 's2', 'bar', '#2B2A28', 'handle', 1, { razmak: 128, duzina: 148, boja: 'crna mat' }],
  ['o9', 'okov', 'rucka', 'Ručka šipka 160 inox', 'UA-160-IN', 'Viefe', 'kom', 38000, 's2', 'bar', '#C9CED3', '', 0, { razmak: 160, duzina: 190, boja: 'inox' }],
  ['o10', 'okov', 'rucka', 'Ručka dugme Ø30 mesing', 'DG-30-MS', 'Viefe', 'kom', 26000, 's2', 'knob', '#C8A45C', '', 0, { razmak: '—', duzina: 30, boja: 'mesing' }],
  ['o11', 'okov', 'mehanizam', 'Aventos HK-S kip krilo', '20K2300', 'Blum', 'komplet', 640000, 's2', 'lift', '', 'liftKit', 1, { za: 'gornji, kip', snaga: '220–500' }],
  ['o12', 'okov', 'mehanizam', 'TIP-ON potiskivač', '956.1004', 'Blum', 'kom', 52000, 's2', 'push', '', 'pusher', 1, { za: 'krilo bez ručke', snaga: '—' }],
  ['o13', 'okov', 'vesaljka', 'Vešaljka za gornji element (par)', 'CAM-807', 'Camar', 'par', 28000, 's2', 'hanger', '', 'hanger', 1, { nosivost: '65 kg', podesivo: 'da' }],
  ['o14', 'okov', 'vesaljka', 'Nosač police 5 mm', 'NP-5', 'GTV', 'kom', 300, 's2', 'pin', '', 'shelfPin', 1, { precnik: '5 mm', podesivo: '—' }],
  ['r1', 'repro', 'spoj', 'Holšraf 4 × 50 upušteni (500 kom)', 'HS-4x50', 'Würth', 'kutija', 145000, 's2', 'screw', '', 'fastenersLump', 1, { pakovanje: '500 kom' }],
  ['r2', 'repro', 'spoj', 'Tipl 8 × 35 (1000 kom)', 'TP-8x35', 'GTV', 'kutija', 98000, 's2', 'dowel', '', '', 0, { pakovanje: '1000 kom' }],
  ['r3', 'repro', 'spoj', 'Klipsa za soklu', 'KL-SOK', 'GTV', 'kom', 1500, 's2', 'clip', '', 'plinthClip', 1, { pakovanje: '1 kom' }],
  ['r4', 'repro', 'montaza', 'Silikon sanitarni providni 280 ml', 'SIL-SAN', 'Ceresit', 'kom', 69000, 's2', 'tube', '', '', 0, { pakovanje: '280 ml' }],
  ['r5', 'repro', 'montaza', 'Zidna lajsna za radnu ploču 3 m', 'LAJ-ZID-3', 'Rehau', 'kom', 125000, 's2', 'strip', '#9A6B43', 'wallStripPerM', 1, { pakovanje: '3 m + 2 kape' }],
  ['r6', 'repro', 'montaza', 'Alu podloga za sudoperu', 'ALU-SUD', 'GTV', 'kom', 89000, 's2', 'pad', '', 'sinkPad', 1, { pakovanje: '1 kom' }],
  ['a1', 'aparati', 'rerna', 'Rerna ugradna 60 crna', 'HBA534BB0', 'Bosch', 'kom', 6499000, '', 'oven', '#1E1F21', '', 0, { mere: '595 × 595 × 548', nisa: '560 × 600 × 550', ugradni: 'da' }],
  ['a2', 'aparati', 'rerna', 'Indukciona ploča 60', 'PUE611BB5E', 'Bosch', 'kom', 4999000, '', 'hob', '#1E1F21', '', 0, { mere: '592 × 51 × 522', nisa: '560 × — × 490', ugradni: 'da' }],
  ['a3', 'aparati', 'hladjenje', 'Frižider ugradni 178', 'KIV87VSE0', 'Bosch', 'kom', 7999000, '', 'fridge', '#F2F2F0', '', 0, { mere: '541 × 1772 × 545', nisa: '560 × 1775 × 550', ugradni: 'da' }],
  ['a4', 'aparati', 'ostalo', 'Mašina za sudove 60', 'SMV4HTX31E', 'Bosch', 'kom', 5999000, '', 'dish', '#C9CED3', '', 0, { mere: '598 × 815 × 550', nisa: '600 × 820 × 550', ugradni: 'da' }],
  ['a5', 'aparati', 'ostalo', 'Aspirator ugradni 60', 'DFS067A51', 'Bosch', 'kom', 3299000, '', 'hood', '#C9CED3', '', 0, { mere: '598 × 203 × 290', nisa: '600 × — × 300', ugradni: 'da' }],
  ['u1', 'usluge', 'pilana', 'Sečenje ploča', 'SEC', '', 'm reza', 5500, 's1', 'saw', '', 'cuttingPerM', 1, {}],
  ['u2', 'usluge', 'pilana', 'CNC bušenje (šarke, ručke)', 'CNC', '', 'element', 25000, 's1', 'drill', '', '', 0, {}],
  ['u3', 'usluge', 'rad', 'Izrada po elementu', 'IZR', '', 'element', 250000, '', 'hammer', '', 'perElement', 1, {}],
  ['u4', 'usluge', 'rad', 'Montaža kod kupca', 'MON', '', 'dan', 1200000, '', 'person', '', 'installDay', 1, {}],
  ['u5', 'usluge', 'rad', 'Prevoz', 'PRE', '', 'km', 6000, '', 'truck', '', '', 0, {}]
];
// [id, sub, name, city, contact, email, phone, leadDays, delivery, categories, colour]
var SUPPLIERS = [
  ['s1', 'pilana', 'Pilana Morava', 'Svilajnac', 'Milan Jovanović', 'porudzbine@pilana-morava.rs', '+381 35 123 456', 3, '2.500 RSD · besplatno od 60.000', ['Ploče', 'Kant', 'Usluge'], '#2E6B4E'],
  ['s2', 'okov', 'Okov Centar', 'Jagodina', 'Ana Petrović', 'prodaja@okovcentar.rs', '+381 35 654 321', 2, 'besplatno', ['Okov', 'Repro'], '#6B4A33'],
  ['s3', 'pilana', 'Ploča Plus', 'Ćuprija', 'Nenad Ilić', 'ponude@plocaplus.rs', '+381 35 777 888', 5, '3.000 RSD', ['Ploče', 'Kant'], '#4A86B8']
];
// fields of the sheet per section: [key, label, kind ('text' | 'num' | 'sel'), unit or options]
var FIELDS = {
  ploce: [['debljina', 'Debljina', 'num', 'mm'], ['format', 'Format ploče', 'text', 'mm'], ['povrsina', 'Površina', 'text', ''], ['sara', 'Šara (smer)', 'sel', ['da', 'ne']]],
  kant: [['debljina', 'Debljina', 'num', 'mm'], ['sirina', 'Širina', 'num', 'mm'], ['materijal', 'Materijal', 'sel', ['ABS', 'PVC', 'melamin']]],
  okov: {
    sarka: [['ugao', 'Ugao otvaranja', 'text', ''], ['tip', 'Tip', 'sel', ['na rub', 'polunaleganje', 'unutra']], ['usporivac', 'Usporivač', 'sel', ['da', 'ne']], ['fronta', 'Za debljinu fronte', 'text', '']],
    vodjica: [['duzina', 'Dužina', 'num', 'mm'], ['nosivost', 'Nosivost', 'text', ''], ['izvlacenje', 'Izvlačenje', 'sel', ['potpuno', 'delimično']], ['zatvaranje', 'Zatvaranje', 'text', '']],
    nogica: [['visina', 'Visina', 'num', 'mm'], ['hod', 'Hod podešavanja', 'text', '']],
    rucka: [['razmak', 'Razmak rupa', 'num', 'mm'], ['duzina', 'Dužina', 'num', 'mm'], ['boja', 'Boja / obrada', 'text', '']],
    mehanizam: [['za', 'Za', 'text', ''], ['snaga', 'Faktor snage', 'text', '']],
    vesaljka: [['nosivost', 'Nosivost', 'text', ''], ['podesivo', 'Podesivo', 'text', ''], ['precnik', 'Prečnik', 'text', '']]
  },
  repro: [['pakovanje', 'Pakovanje', 'text', '']],
  aparati: [['mere', 'Mere Š × V × D', 'text', 'mm'], ['nisa', 'Niša Š × V × D', 'text', 'mm'], ['ugradni', 'Ugradni', 'sel', ['da', 'ne']]],
  usluge: []
};
var UNITS = ['kom', 'par', 'komplet', 'm', 'm²', 'ploča', 'komad', 'kutija', 'm reza', 'element', 'dan', 'km', 'paušal'];
