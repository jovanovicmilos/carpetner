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
    /** Text cut with "…" to `max` points wide — only where space is fixed and the text is a hint (montažni list); never in saw-shop files. */
    fit(t: string, max: number, sz = 10, font: PDFFont = reg) {
      if (font.widthOfTextAtSize(t, sz) <= max) return t;
      while (t && font.widthOfTextAtSize(t + '…', sz) > max) t = t.slice(0, -1);
      return t + '…';
    },
    rule(color = LINE, t = 0.6) { w.page.drawLine({ start: { x: M, y: w.y }, end: { x: W - M, y: w.y }, thickness: t, color }); },
    /** New page when fewer than `need` points are left; returns true when it broke. */
    room(need: number) { if (w.y - need < M) { w.page = doc.addPage([W, H]); w.y = H - M; return true; } return false; },
    /** Text broken into lines of at most `max` points (at spaces; a word longer than a line is split) — nothing is cut off. */
    wrap(t: string, max: number, sz = 10, font: PDFFont = reg) {
      const out: string[] = [];
      let line = '';
      for (const word of t.split(' ')) {
        let wd = word;
        while (font.widthOfTextAtSize(wd, sz) > max && wd.length > 1) { // a word wider than the cell: split it
          let k = wd.length - 1;
          while (k > 1 && font.widthOfTextAtSize(wd.slice(0, k), sz) > max) k--;
          if (line) { out.push(line); line = ''; }
          out.push(wd.slice(0, k)); wd = wd.slice(k);
        }
        const next = line ? `${line} ${wd}` : wd;
        if (line && font.widthOfTextAtSize(next, sz) > max) { out.push(line); line = wd; } else line = next;
      }
      out.push(line);
      return out;
    },
    /** A bordered table: header row with the column names (repeated after a page break), one row per line; long text wraps in its
     *  cell and the row grows (user 2026-12-04: kant codes like „2D 2K“ must never be cut with „…“). */
    table(cols: { t: string; w: number; right?: boolean; bold?: boolean }[], rows: (string | number)[][]) {
      const sz = 8.5, LH = 10.5, PAD = 5, fixed = cols.slice(0, -1).reduce((a, k) => a + k.w, 0);
      const widths = cols.map((c, i) => (i === cols.length - 1 ? W - 2 * M - fixed : c.w)); // the last column takes the rest
      const fontOf = (i: number, head: boolean) => (head || cols[i].bold ? bold : reg);
      const layout = (cells: string[], head: boolean) => widths.map((cw, i) => w.wrap(cells[i] ?? '', cw - 8, sz, fontOf(i, head)));
      const height = (lines: string[][]) => Math.max(...lines.map(l => l.length)) * LH + 2 * PAD - (LH - sz);
      const line = (lines: string[][], head: boolean) => {
        const rh = height(lines);
        let x = M;
        widths.forEach((cw, i) => {
          w.page.drawRectangle({ x, y: w.y - rh, width: cw, height: rh, borderColor: LINE, borderWidth: 0.6, ...(head && { color: HEAD }) });
          const font = fontOf(i, head);
          lines[i].forEach((t, k) => w.page.drawText(t, { x: cols[i].right ? x + cw - 4 - font.widthOfTextAtSize(t, sz) : x + 4, y: w.y - PAD - sz + 1.5 - k * LH, size: sz, font, color: INK }));
          x += cw;
        });
        w.y -= rh;
      };
      const headLines = layout(cols.map(c => c.t), true), head = () => line(headLines, true);
      w.room(height(headLines) + 40); head();
      for (const r of rows) { const l = layout(r.map(String), false); if (w.room(height(l))) head(); line(l, false); }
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
