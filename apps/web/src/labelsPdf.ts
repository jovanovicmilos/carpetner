// Part labels for the saw shop / workshop (Krojna lista → Šta šaljem → „Nalepnice za delove (QR po delu)“): one label per piece,
// A4 sheet of 3 × 8 labels 70 × 37 mm (the common self-adhesive sheet), sorted by board then unit. The QR holds the same text as the
// label, so a phone reads it without the app. No customer data (order reference only, user 2026-12-04).
import { edgeCode, exportParts, format, generateParts, type Project } from 'engine';
import qrcode from 'qrcode-generator';
import { rgb } from 'pdf-lib';
import { A4, INK, MUTED, pdfWriter } from './pdfKit';

const COLS = 3, ROWS = 8, PAD = 8;

export interface Label { unit: string; name: string; size: string; material: string; edges: string; n: string; l?: true }

/** One entry per piece to cut (qty expanded), in board → unit order. */
export function labelsOf(project: Project, skipBoards: string[] = []): Label[] {
  const u = project.unit, unitLabel = (id: string) => project.elements.find(e => e.id === id)?.label ?? id;
  const parts = exportParts(generateParts(project), { skipBoards }).filter(p => p.qty > 0)
    .sort((a, b) => a.materialId.localeCompare(b.materialId) || unitLabel(a.elementId).localeCompare(unitLabel(b.elementId), 'sr', { numeric: true }));
  return parts.flatMap(p => Array.from({ length: p.qty }, (_, i) => ({
    unit: unitLabel(p.elementId), name: p.name, size: `${format(p.length, u)} × ${format(p.width, u)} ${u}`,
    material: project.materials[p.materialId]?.name ?? p.materialId, edges: edgeCode(p.edges, project.rules, p.lCut), n: `${i + 1}/${p.qty}`, ...(p.lCut ? { l: true as const } : {}),
  })));
}

export async function labelsPdf(project: Project, ref: string, skipBoards: string[] = []): Promise<Uint8Array> {
  const pdf = await pdfWriter(`Nalepnice — ${ref}`, A4.portrait);
  const { doc, reg, bold, W, H } = pdf;
  const lw = W / COLS, lh = H / ROWS, labels = labelsOf(project, skipBoards);
  labels.forEach((l, i) => {
    const k = i % (COLS * ROWS);
    if (i && !k) pdf.page = doc.addPage([W, H]);
    const x = (k % COLS) * lw, top = H - Math.floor(k / COLS) * lh, page = pdf.page;
    // dashed cut line around each label (user 2026-12-04: plain paper is cut by hand)
    page.drawRectangle({ x, y: top - lh, width: lw, height: lh, borderColor: MUTED, borderWidth: 0.5, borderDashArray: [3, 2] });
    const qr = qrcode(0, 'L');
    qr.addData(`${ref} | ${l.unit} ${l.name} | ${l.size} | ${l.n}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, d => (d === 'đ' ? 'dj' : 'Dj')));
    qr.make();
    const n = qr.getModuleCount(), side = 54, cell = side / n, qx = x + lw - PAD - side, qy = top - lh + PAD; // bottom right, the text keeps the width
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) page.drawRectangle({ x: qx + c * cell, y: qy + (n - 1 - r) * cell, width: cell, height: cell, color: rgb(0, 0, 0) });
    // the whole text always (user 2026-12-04: nothing cut with „…“): a long line gets smaller letters instead
    const shrink = (t: string, max: number, sz: number, font = reg) => Math.min(sz, (sz * max) / Math.max(1, font.widthOfTextAtSize(t, sz)));
    const tw = lw - 2 * PAD, line = (t: string, dy: number, sz: number, font = reg, color = INK) =>
      page.drawText(t, { x: x + PAD, y: top - PAD - dy, size: shrink(t, tw, sz, font), font, color });
    line(`${l.unit} · ${l.name}`, 10, 10, bold);
    line(l.size, 26, 11, bold);
    const beside = (t: string, dy: number) => page.drawText(t, { x: x + PAD, y: top - PAD - dy, size: shrink(t, qx - x - PAD - 4, 7.5), font: reg, color: INK });
    beside(l.material, 40); beside(`Kant: ${l.edges}`, 52); // left of the QR
    // L piece (Ugaoni L, design UgaoniL): small L drawing left of the QR, between the text and the order line
    if (l.l) page.drawSvgPath('M1 1H13V6H6V13H1Z', { x: qx - 18, y: qy + 30, scale: 1, color: rgb(0.918, 0.859, 0.769), borderColor: INK, borderWidth: 0.8 });
    page.drawText(`${ref} · ${l.n}`, { x: x + PAD, y: top - lh + PAD, size: 7, font: reg, color: MUTED });
  });
  return doc.save(); // no page numbers: they would print on the labels
}
