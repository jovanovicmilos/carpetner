// Drawn stand-ins for catalogue pictures (design/src/katalog/pic.js, ported 1:1): the card shows the uploaded photo / decor
// scan; without one, this drawing of the kind (never an empty box, docs/ADMIN_KATALOG.md §7).
/* eslint-disable prefer-const -- kept as in the reference */
const INK = '#3D3A35', STEEL = '#C9CED3', STEEL2 = '#A9B0B7', WHITE = '#FFFFFF';
/** One path of a drawn picture (viewBox 0 0 160 120). */
export interface PicPath { d: string; f: string; s: string; w: number }
export function shade(hex: string, k: number) {
  let n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = function (c: number) { return Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); };
  return '#' + [f(r), f(g), f(b)].map(function (c) { return ('0' + c.toString(16)).slice(-2); }).join('');
}
function rr(x: number, y: number, w: number, h: number, r: number) { return 'M' + (x + r) + ' ' + y + 'h' + (w - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + (h - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + r + 'h' + (-(w - 2 * r)) + 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + (-r) + 'v' + (-(h - 2 * r)) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + (-r) + 'z'; }
function circ(cx: number, cy: number, r: number) { return 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0z'; }
function P(d: string, f?: string, s?: string, w?: number): PicPath { return { d: d, f: f || 'none', s: s || 'none', w: w || 0 }; }
export function PIC(kind: string, c?: string): PicPath[] {
  c = c || '#D8D3C9';
  const o: PicPath[] = [];
  if (kind === 'uni' || kind === 'wood' || kind === 'stone') {
    o.push(P('M0 0h160v120H0z', c));
    if (kind === 'wood') for (let i = 0; i < 14; i++) { let y = 6 + i * 8.4 + (i % 3) * 1.3; o.push(P('M0 ' + y + 'C40 ' + (y - 3 + (i % 2) * 5) + ' 90 ' + (y + 4) + ' 160 ' + (y - 2 + (i % 4)), 'none', shade(c, i % 2 ? -0.16 : -0.08), 1 + (i % 3) * 0.5)); }
    if (kind === 'wood') o.push(P('M58 52c6-6 14-6 18 0s-4 12-12 10-10-6-6-10z', 'none', shade(c, -0.25), 1.2));
    if (kind === 'stone') for (let j = 0; j < 70; j++) { let x = (j * 37) % 157 + 2, yy = (j * 53) % 117 + 2; o.push(P(circ(x, yy, 0.6 + (j % 4) * 0.45), shade(c, j % 3 ? 0.22 : -0.3))); }
    o.push(P('M0 0h160v120H0z', 'none', 'rgba(0,0,0,0.08)', 1));
    return o;
  }
  if (kind === 'edge' || kind === 'edgeWood') {
    o.push(P(circ(66, 62, 44), c, INK, 1.4));
    for (let e = 0; e < 5; e++) o.push(P(circ(66, 62, 38 - e * 6), 'none', shade(c, -0.18), 0.8));
    o.push(P(circ(66, 62, 12), '#F3F1EC', INK, 1.2));
    o.push(P('M100 34h52v14h-52z', c, INK, 1.2));
    if (kind === 'edgeWood') o.push(P('M104 41h44', 'none', shade(c, -0.25), 1));
    return o;
  }
  if (kind === 'hinge') {
    o.push(P(circ(56, 60, 24), STEEL, INK, 1.6), P(circ(56, 60, 17), shade(STEEL, -0.18), INK, 1));
    o.push(P('M72 48h48a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H72z', STEEL, INK, 1.6));
    o.push(P('M126 52l18-8v32l-18-8z', STEEL2, INK, 1.4), P(circ(108, 60, 3.2), WHITE, INK, 1.2), P(circ(90, 60, 3.2), WHITE, INK, 1.2));
    o.push(P(circ(42, 46, 3), WHITE, INK, 1), P(circ(42, 74, 3), WHITE, INK, 1));
    return o;
  }
  if (kind === 'slide') {
    o.push(P(rr(14, 46, 132, 16, 3), STEEL, INK, 1.5), P(rr(22, 62, 120, 12, 3), STEEL2, INK, 1.4));
    for (let s = 0; s < 6; s++) o.push(P(circ(34 + s * 20, 54, 2.6), WHITE, INK, 1));
    o.push(P('M146 50v20', 'none', INK, 2));
    return o;
  }
  if (kind === 'drawer') {
    o.push(P('M24 40l70-14 44 14v40l-70 14-44-14z', '#E8E9EB', INK, 1.5), P('M24 40l44 14 70-14', 'none', INK, 1.2), P('M68 54v40', 'none', INK, 1.2));
    o.push(P('M30 48l32 10', 'none', STEEL2, 6));
    return o;
  }
  if (kind === 'leg') {
    o.push(P(rr(64, 18, 32, 12, 2), '#2B2A28', INK, 1.2), P(rr(70, 30, 20, 58, 4), '#3D3A35', INK, 1.2));
    for (let l = 0; l < 6; l++) o.push(P('M70 ' + (40 + l * 7) + 'h20', 'none', '#6B675F', 1));
    o.push(P('M56 88h48l-6 14H62z', '#2B2A28', INK, 1.2));
    return o;
  }
  if (kind === 'bar') {
    o.push(P(rr(14, 52, 132, 12, 6), c, INK, 1.4), P('M30 64v14M130 64v14', 'none', INK, 4));
    o.push(P('M24 56h112', 'none', shade(c, 0.35), 2));
    return o;
  }
  if (kind === 'knob') {
    o.push(P(circ(80, 52, 26), c, INK, 1.6), P(circ(74, 46, 9), shade(c, 0.4)), P('M72 78h16v20H72z', shade(c, -0.25), INK, 1.2));
    return o;
  }
  if (kind === 'lift') {
    o.push(P(rr(22, 30, 46, 64, 6), '#E8E9EB', INK, 1.5), P('M60 46l70-22', 'none', INK, 6), P('M60 46l70-22', 'none', STEEL, 3.6), P(circ(60, 46, 6), STEEL2, INK, 1.2), P(circ(132, 24, 5), STEEL2, INK, 1.2));
    return o;
  }
  if (kind === 'push') {
    o.push(P(rr(40, 46, 70, 26, 6), '#E8E9EB', INK, 1.5), P(rr(110, 52, 20, 14, 4), '#6B675F', INK, 1.2), P('M130 59h14', 'none', INK, 2));
    return o;
  }
  if (kind === 'hanger') {
    o.push(P('M30 30h70v60H30z', '#E8E9EB', INK, 1.5), P('M100 40h30v14l-10 8h-20z', STEEL, INK, 1.4), P(circ(46, 52, 4), WHITE, INK, 1), P(circ(46, 72, 4), WHITE, INK, 1));
    return o;
  }
  if (kind === 'pin') {
    o.push(P('M40 60h60', 'none', STEEL2, 10), P('M40 60h60', 'none', INK, 0.8), P('M100 46h24v28h-24z', STEEL, INK, 1.4));
    return o;
  }
  if (kind === 'screw') {
    o.push(P('M30 50h12v20H30z', '#C8A45C', INK, 1.2), P('M42 54h96l8 6-8 6H42z', '#D8BE7E', INK, 1.2));
    for (let t = 0; t < 12; t++) o.push(P('M' + (48 + t * 8) + ' 54l4 12', 'none', INK, 1));
    o.push(P('M33 60h6M36 53v14', 'none', INK, 1.4));
    return o;
  }
  if (kind === 'dowel') {
    for (let d2 = 0; d2 < 3; d2++) { o.push(P(rr(30 + d2 * 34, 24 + d2 * 10, 22, 70, 9), '#E2C99A', INK, 1.3)); for (let g = 0; g < 6; g++) o.push(P('M' + (32 + d2 * 34) + ' ' + (36 + d2 * 10 + g * 9) + 'h18', 'none', '#B08E58', 1)); }
    return o;
  }
  if (kind === 'clip') {
    o.push(P('M50 30h40v18l-10 8v34H60V56l-10-8z', '#2B2A28', INK, 1.2), P('M60 70h20', 'none', '#6B675F', 2));
    return o;
  }
  if (kind === 'tube') {
    o.push(P('M24 50h88l10 6v8l-10 6H24z', WHITE, INK, 1.5), P('M122 58l26-2v8l-26-2z', '#E8E9EB', INK, 1.2), P('M36 50v20M100 50v20', 'none', '#2E6B4E', 2), P('M48 58h40', 'none', '#2E6B4E', 3));
    return o;
  }
  if (kind === 'strip') {
    o.push(P('M10 58h140v14H10z', c, INK, 1.3), P('M10 58c0-10 6-16 16-16h124v16', shade(c, 0.15), INK, 1.3), P('M10 58h140', 'none', shade(c, -0.25), 1));
    return o;
  }
  if (kind === 'pad') {
    o.push(P('M24 40l80-12 34 16-80 14z', '#DDE1E5', INK, 1.4), P('M24 40v30l34 16v-30', '#C4CAD0', INK, 1.4), P('M58 86l80-14V44', 'none', INK, 1.4));
    return o;
  }
  if (kind === 'oven' || kind === 'dish' || kind === 'fridge' || kind === 'hood' || kind === 'hob') {
    let dark = kind === 'oven' || kind === 'hob';
    if (kind === 'fridge') { o.push(P(rr(52, 6, 56, 108, 4), c, INK, 1.4), P('M52 52h56', 'none', INK, 1.2), P('M100 20v20M100 62v30', 'none', '#8A8378', 2.6)); return o; }
    if (kind === 'hood') { o.push(P('M30 54h100v18H30z', c, INK, 1.4), P('M62 20h36v34H62z', shade(c, -0.1), INK, 1.3), P('M40 66h20', 'none', INK, 1.4)); return o; }
    if (kind === 'hob') { o.push(P(rr(18, 34, 124, 54, 5), c, INK, 1.4)); [[52, 56, 14], [104, 56, 11], [52, 76, 9], [104, 76, 9]].forEach(function (z: number[]) { o.push(P(circ(z[0], z[1] - 2, z[2]), 'none', '#6B675F', 1.4)); }); return o; }
    o.push(P(rr(26, 14, 108, 96, 4), c, INK, 1.4));
    if (dark) { o.push(P('M26 32h108', 'none', '#6B675F', 1.2), P(rr(38, 42, 84, 56, 4), '#34363A', '#6B675F', 1.2), P('M44 36h72', 'none', STEEL, 3)); }
    else { o.push(P('M26 28h108', 'none', INK, 1.2), P('M42 21h40', 'none', '#6B675F', 2)); }
    return o;
  }
  // services
  const icon = ({
    saw: ['M40 84h80', circ(80, 56, 26), 'M80 30v-6M80 82v6M54 56h-6M106 56h6M62 38l-4-4M98 74l4 4M98 38l4-4M62 74l-4 4', circ(80, 56, 6)],
    drill: ['M30 50h60v20H30z', 'M90 56h34v8H90z', 'M124 60h20', 'M46 70v20h20V70'],
    hammer: ['M44 40h44v18H44z', 'M70 58l40 40', 'M62 104h60'],
    person: [circ(80, 40, 16), 'M50 104c2-22 14-32 30-32s28 10 30 32'],
    truck: ['M20 44h76v40H20z', 'M96 58h26l16 14v12H96z', circ(46, 88, 9), circ(118, 88, 9)]
  } as Record<string, string[]>)[kind] || ['M40 40h80v40H40z'];
  icon.forEach(function (d: string) { o.push(P(d, 'none', '#2E6B4E', 3.2)); });
  return o;
}
