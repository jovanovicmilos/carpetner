// Montažni list (docs/NERAVNI_ZIDOVI.md §4): the fitter's sheet for uneven walls — the plan with the units and the numbered
// places, the places with the chosen solution and a box to tick, what to bring ("Za montažu"), and the flatness of each
// measured wall. A4 landscape, vector, from the same model (wallFit / fitPlaces / fitMaterials).
import {
  customerKindOf, elementBox, fitMaterials, fitPlaces, interiorSide, roomWalls, SOLUTION_NAME, wallFit, wallGeoms, wallPoint, type Project,
} from 'engine';
import { rgb } from 'pdf-lib';
import { A4, INK, LINE, M, MUTED, pdfWriter } from './pdfKit';

const ORANGE = rgb(0.76, 0.255, 0.047), WALL = rgb(0.11, 0.106, 0.098), UNIT = rgb(0.93, 0.9, 0.85), UNIT_UP = rgb(0.85, 0.82, 0.76);
const BAND: Record<string, string> = { base: 'donji', wall: 'gornji', tall: 'visoki' };
const f1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');

export async function montazniListPdf(project: Project, date: Date): Promise<Uint8Array> {
  const fit = wallFit(project), places = fitPlaces(project, fit), mats = fitMaterials(project, fit);
  const pdf = await pdfWriter(`Montažni list — ${project.name}`, A4.landscape);
  const { reg, bold, W, text, right, rule, room, fit: cut } = pdf;

  text('Montažni list', M, 22, bold);
  right(date.toLocaleDateString('sr-Latn'), W - M, 10, reg, MUTED);
  pdf.y -= 20;
  const who = project.customer?.trim() ? `${customerKindOf(project) === 'company' ? 'Firma' : 'Kupac'}: ${project.customer} · ` : '';
  text(`${who}${project.name} · ${places.length} ${places.length === 1 ? 'mesto' : 'mesta'} za montažu · mere u mm`, M, 11, reg, MUTED);
  pdf.y -= 12; rule(INK, 1); pdf.y -= 16;

  // ---- plan (left), fitted into a box; plan Y grows down, PDF Y up
  const top = pdf.y, box = { x: M, y: M + 40, w: 400, h: top - M - 40 };
  const geoms = wallGeoms(project.room), walls = roomWalls(project.room);
  const pts = walls.flatMap(w => [w.a, w.b]);
  const minX = Math.min(...pts.map(p => p.x)) - 400, maxX = Math.max(...pts.map(p => p.x)) + 400, minY = Math.min(...pts.map(p => p.y)) - 400, maxY = Math.max(...pts.map(p => p.y)) + 400;
  const k = Math.min(box.w / (maxX - minX), box.h / (maxY - minY));
  const P = (p: { x: number; y: number }) => ({ x: box.x + (p.x - minX) * k, y: box.y + box.h - (p.y - minY) * k });
  for (const w of walls) pdf.page.drawLine({ start: P(w.a), end: P(w.b), thickness: Math.max(1.5, w.thickness * k), color: WALL });
  for (const o of project.room.openings) {
    const g = geoms[o.wallId];
    if (g) pdf.page.drawLine({ start: P(wallPoint(g, o.offset, 0)), end: P(wallPoint(g, o.offset + o.width, 0)), thickness: Math.max(1.5, g.th * k) + 0.5, color: o.kind === 'window' ? rgb(0.82, 0.89, 0.96) : rgb(1, 1, 1) });
  }
  for (const e of [...project.elements].sort((a, b) => Number(a.kind === 'wall') - Number(b.kind === 'wall'))) {
    const b = elementBox(geoms, e);
    if (!b) continue;
    const a = P({ x: b.x0, y: b.y1 }), c = P({ x: b.x1, y: b.y0 });
    pdf.page.drawRectangle({ x: a.x, y: a.y, width: c.x - a.x, height: c.y - a.y, color: e.kind === 'wall' ? undefined : UNIT, borderColor: e.kind === 'wall' ? MUTED : UNIT_UP, borderWidth: 0.6, borderDashArray: e.kind === 'wall' ? [2, 2] : undefined });
    if (e.kind !== 'wall') { const t = e.label; pdf.page.drawText(t, { x: (a.x + c.x) / 2 - reg.widthOfTextAtSize(t, 6.5) / 2, y: (a.y + c.y) / 2 - 2, size: 6.5, font: reg, color: INK }); }
  }
  for (const pl of places) {
    const g = geoms[pl.wall];
    if (!g) continue;
    const side = interiorSide(geoms, pl.wall), h = g.th / 2, off = 14 / k;
    if (pl.kind === 'zid') pdf.page.drawLine({ start: P(wallPoint(g, pl.from!, h + 20, side)), end: P(wallPoint(g, pl.to!, h + 20, side)), thickness: 2.5, color: ORANGE });
    const mark = pl.kind === 'zid' ? wallPoint(g, (pl.from! + pl.to!) / 2, -(h + off), side)
      : pl.kind === 'ugao' ? (() => { const c = wallPoint(g, 0, -(h + off), side); return { x: c.x - g.ux * off, y: c.y - g.uy * off }; })()
      : wallPoint(g, g.inner / 2, h + 900, side);
    const m = P(mark), t = String(pl.n);
    pdf.page.drawCircle({ x: m.x, y: m.y, size: 7, color: ORANGE });
    pdf.page.drawText(t, { x: m.x - bold.widthOfTextAtSize(t, 8) / 2, y: m.y - 2.8, size: 8, font: bold, color: rgb(1, 1, 1) });
  }
  for (const w of walls) { // wall letters outside the room
    const g = geoms[w.id], side = interiorSide(geoms, w.id), c = P(wallPoint(g, g.inner / 2, -(g.th / 2 + 40 / k), side));
    pdf.page.drawText(`${w.id} · ${g.inner}`, { x: c.x - reg.widthOfTextAtSize(`${w.id} · ${g.inner}`, 7) / 2, y: c.y - 2, size: 7, font: reg, color: MUTED });
  }
  pdf.page.drawText('Narandžasto: zazor uz zid · broj = mesto u spisku desno · isprekidano: gornji elementi', { x: M, y: M + 22, size: 8, font: reg, color: MUTED });

  // ---- places (right column), then materials and flatness; a new page continues full width
  let x0 = M + box.w + 24, x1 = W - M;
  const fresh = () => { x0 = M; x1 = W - M; };
  const need = (h: number) => { if (room(h)) fresh(); };
  pdf.y = top;
  const head = (t: string) => { need(40); pdf.page.drawText(t, { x: x0, y: pdf.y, size: 13, font: bold, color: INK }); pdf.y -= 8; pdf.page.drawLine({ start: { x: x0, y: pdf.y }, end: { x: x1, y: pdf.y }, thickness: 0.6, color: LINE }); pdf.y -= 14; };
  const line = (t: string, x: number, sz = 9.5, font = reg, color = INK) => pdf.page.drawText(cut(t, x1 - x, sz, font), { x, y: pdf.y, size: sz, font, color });

  head('Mesta za montažu');
  if (!places.length) { line('Nema odstupanja zidova iznad praga — ništa posebno za montažu.', x0, 10, reg, MUTED); pdf.y -= 16; }
  for (const pl of places) {
    const sols = pl.kind === 'zid' ? pl.items.map(i => `${BAND[i.band]}: ${i.chosen ? SOLUTION_NAME[i.chosen] : 'ništa'}${i.chosen !== i.suggested ? ' (izabrano)' : ''}`) : pl.chips;
    need(26 + sols.length * 12);
    pdf.page.drawCircle({ x: x0 + 7, y: pdf.y + 3, size: 7, color: ORANGE });
    pdf.page.drawText(String(pl.n), { x: x0 + 7 - bold.widthOfTextAtSize(String(pl.n), 8) / 2, y: pdf.y, size: 8, font: bold, color: rgb(1, 1, 1) });
    pdf.page.drawRectangle({ x: x1 - 10, y: pdf.y - 1, width: 9, height: 9, borderColor: INK, borderWidth: 0.8 });
    line(pl.title, x0 + 20, 10.5, bold); pdf.y -= 12;
    line(pl.sub, x0 + 20, 9, reg, MUTED); pdf.y -= 12;
    for (const s of sols) { line(`→ ${s}`, x0 + 20, 9.5); pdf.y -= 12; }
    pdf.y -= 6;
  }
  const tick = 'kućica desno: urađeno';
  pdf.page.drawText(tick, { x: W - M - reg.widthOfTextAtSize(tick, 8), y: top + 4, size: 8, font: reg, color: MUTED });

  if (mats.length) {
    pdf.y -= 4; head('Za montažu — poneti');
    for (const [t, q] of mats) { need(14); line(t, x0); const w = reg.widthOfTextAtSize(q, 9.5); pdf.page.drawText(q, { x: x1 - w, y: pdf.y, size: 9.5, font: reg, color: INK }); pdf.y -= 14; }
  }

  // ---- flatness per measured wall: the face (×), the units' back line, the gap
  for (const w of project.room.walls.filter(x => x.profile?.length)) {
    const back = Math.max(0, ...fit.runs.filter(r => r.wall === w.id).map(r => r.offset)), prof = w.profile!;
    pdf.y -= 10; need(130);
    head(`Ravnost zida ${w.id}`);
    line(`poleđina elemenata ${f1(back)} mm od prave linije zida`, x0, 9, reg, MUTED); pdf.y -= 6;
    const cw = x1 - x0, ch = 70, cy = pdf.y - ch;
    const lo = Math.min(0, ...prof.map(q => q.dev)) - 1, hi = Math.max(back, ...prof.map(q => q.dev)) + 1.5;
    const X = (t: number) => x0 + (cw * t) / w.length, Y = (d: number) => cy + (ch * (d - lo)) / (hi - lo);
    for (const r of fit.runs.filter(r => r.wall === w.id)) for (const s of r.strips) pdf.page.drawRectangle({ x: X(s.from), y: cy, width: X(s.to) - X(s.from), height: ch, color: rgb(1, 0.945, 0.91) });
    pdf.page.drawLine({ start: { x: x0, y: Y(0) }, end: { x: x1, y: Y(0) }, thickness: 0.6, color: MUTED });
    pdf.page.drawLine({ start: { x: x0, y: Y(back) }, end: { x: x1, y: Y(back) }, thickness: 0.8, color: rgb(0.42, 0.29, 0.2), dashArray: [4, 3] });
    prof.slice(1).forEach((q, i) => pdf.page.drawLine({ start: { x: X(prof[i].at), y: Y(prof[i].dev) }, end: { x: X(q.at), y: Y(q.dev) }, thickness: 1.4, color: INK }));
    pdf.y = cy - 12;
    line(`0 … ${w.length} mm · crno: zid · isprekidano: poleđina elemenata · senčeno: zazor`, x0, 8, reg, MUTED);
    pdf.y -= 16;
  }
  return pdf.save();
}
