// Shared PDF writer for Kroj documents (quote, cut list): A4 pages, Inter with Serbian letters, simple text / rule / page-break helpers.
// Inter is embedded whole: pdf-lib's OTF subsetting garbles the text (so a PDF is ~575 KB).
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import regularUrl from './assets/fonts/Inter-Regular.otf?url';
import semiboldUrl from './assets/fonts/Inter-SemiBold.otf?url';
import { BRAND } from './brand';

export const INK = rgb(0.11, 0.106, 0.098), MUTED = rgb(0.373, 0.353, 0.322), LINE = rgb(0.867, 0.847, 0.808), HEAD = rgb(0.953, 0.945, 0.925);
export const A4 = { portrait: [595.28, 841.89], landscape: [841.89, 595.28] } as const;
export const M = 48;

export type Pdf = Awaited<ReturnType<typeof pdfWriter>>;

/** A document with a cursor `y` (top down); helpers draw at the cursor, `room()` starts a new page when space runs out. */
export async function pdfWriter(title: string, size: readonly [number, number] = A4.portrait) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [reg, bold] = await Promise.all([regularUrl, semiboldUrl].map(async u => doc.embedFont(await (await fetch(u)).arrayBuffer())));
  doc.setTitle(title);
  doc.setCreator(BRAND.name);
  const [W, H] = size;
  const w = {
    doc, reg, bold, W, H, y: H - M, page: doc.addPage([W, H]) as PDFPage,
    text(t: string, x: number, sz = 10, font: PDFFont = reg, color = INK) { w.page.drawText(t, { x, y: w.y, size: sz, font, color }); },
    right(t: string, x: number, sz = 10, font: PDFFont = reg, color = INK) { w.text(t, x - font.widthOfTextAtSize(t, sz), sz, font, color); },
    /** Text cut with "…" to `max` points wide. */
    fit(t: string, max: number, sz = 10, font: PDFFont = reg) {
      if (font.widthOfTextAtSize(t, sz) <= max) return t;
      while (t && font.widthOfTextAtSize(t + '…', sz) > max) t = t.slice(0, -1);
      return t + '…';
    },
    rule(color = LINE, t = 0.6) { w.page.drawLine({ start: { x: M, y: w.y }, end: { x: W - M, y: w.y }, thickness: t, color }); },
    /** New page when fewer than `need` points are left; returns true when it broke. */
    room(need: number) { if (w.y - need < M) { w.page = doc.addPage([W, H]); w.y = H - M; return true; } return false; },
    /** A bordered table: header row with the column names (repeated after a page break), one row per line, text cut to the cell. */
    table(cols: { t: string; w: number; right?: boolean; bold?: boolean }[], rows: (string | number)[][]) {
      const RH = 16, sz = 8.5, fixed = cols.slice(0, -1).reduce((a, k) => a + k.w, 0);
      const widths = cols.map((c, i) => (i === cols.length - 1 ? W - 2 * M - fixed : c.w)); // the last column takes the rest
      const line = (cells: string[], head: boolean) => {
        let x = M;
        widths.forEach((cw, i) => {
          w.page.drawRectangle({ x, y: w.y - RH, width: cw, height: RH, borderColor: LINE, borderWidth: 0.6, ...(head && { color: HEAD }) });
          const font = head || cols[i].bold ? bold : reg, t = w.fit(cells[i] ?? '', cw - 8, sz, font);
          w.page.drawText(t, { x: cols[i].right ? x + cw - 4 - font.widthOfTextAtSize(t, sz) : x + 4, y: w.y - RH + 5, size: sz, font, color: INK });
          x += cw;
        });
        w.y -= RH;
      };
      const head = () => line(cols.map(c => c.t), true);
      w.room(RH * 3); head();
      for (const r of rows) { if (w.room(RH)) head(); line(r.map(String), false); }
    },
    /** Page numbers "n / total" and the bytes. */
    async save() {
      const pages = doc.getPages();
      pages.forEach((p, i) => { const t = `${i + 1} / ${pages.length}`; p.drawText(t, { x: W - M - reg.widthOfTextAtSize(t, 8), y: 24, size: 8, font: reg, color: MUTED }); });
      return doc.save();
    },
  };
  return w;
}
