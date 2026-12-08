// Cut list PDF for the saw shop (Krojna lista → "Preuzmi PDF / Excel" and sending): A4 landscape, parts merged per material
// with edges and cut sizes, edge order meters, worktops with cutouts, hardware — the parts the user ticked in "Šta šaljem".
import {
  cutListRows, edgeTotals, exportParts, format, generateParts, hardware, mergeParts, sheetEstimate, wallPanels, worktops, type Part, type Project,
} from 'engine';
import { kindName, ownName } from './labels';
import { A4, INK, M, MUTED, pdfWriter } from './pdfKit';

/** Columns of the part table in the PDF and Excel (Podešavanje izvoza can hide all but Deo, Kom, Dužina, Širina); `r` = a cutListRows line. */
export const PART_COLS: { id: string; t: (u: string) => string; w: number; right?: boolean; bold?: boolean; fixed?: boolean; v: (r: (string | number)[], i: number, grain: boolean) => string | number }[] = [
  { id: 'nr', t: () => 'Br.', w: 28, right: true, v: (_, i) => i + 1 },
  { id: 'deo', t: () => 'Deo', w: 125, fixed: true, v: r => r[1] },
  { id: 'el', t: () => 'Elementi', w: 100, v: r => r[2] },
  { id: 'kom', t: () => 'Kom', w: 36, right: true, bold: true, fixed: true, v: r => r[3] },
  { id: 'l', t: u => `Dužina (${u})`, w: 62, right: true, fixed: true, v: r => r[4] },
  { id: 'w', t: u => `Širina (${u})`, w: 62, right: true, fixed: true, v: r => r[5] },
  { id: 'kant', t: () => 'Kant', w: 92, v: r => r[6] },
  { id: 'boja', t: () => 'Boja kanta', w: 75, v: r => r[7] },
  { id: 'cut', t: u => `Za sečenje (${u})`, w: 92, right: true, v: r => `${r[12]} × ${r[13]}` },
  { id: 'nap', t: () => 'Napomena', w: 0, v: (r, _, grain) => r[14] || (grain ? 'šara ↑' : '') },
];
export const partCols = (hide: string[]) => PART_COLS.filter(c => c.fixed || !hide.includes(c.id));

/**
 * Export „Po elementu“ (user 2026-12-08: „kao kad grupišem po elementima“): one group per element as Krojna lista → Grupiši po
 * elementu — its lines unmerged, the position (D1-2) in the Elementi column (r[2]), the board in r[0]; parts of no element
 * (plinth per run, lines added by hand) last. Rows are cutListRows lines.
 */
export function elementGroups(project: Project, parts: Part[]): { title: string; rows: (string | number)[][] }[] {
  const rows = (ps: Part[]) => cutListRows(ps.map(p => ({ ...mergeParts([p])[0], elementIds: [p.pos] })), project.materials, project.unit, project.rules).slice(1);
  const ids = new Set(project.elements.map(e => e.id));
  return [
    ...[...project.elements].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
      .map(el => ({ title: `${el.label} · ${kindName(el)} ${el.width}${ownName(el)}`, rows: rows(parts.filter(p => p.elementId === el.id)) })),
    { title: 'Ostalo (sokla po nizu, dodato ručno)', rows: rows(parts.filter(p => !ids.has(p.elementId))) },
  ].filter(g => g.rows.length);
}
/** The row's board has grain and the rules follow it (Napomena „šara ↑“). */
export const grainOf = (project: Project, r: (string | number)[]) => !!(project.rules.followGrain && Object.values(project.materials).find(m => m.name === r[0])?.grain);
/** Part-table columns per element: Poz. instead of Elementi, and the board (Materijal) after Deo. */
// narrower than PART_COLS so Napomena keeps ~70 pt next to the added Materijal column
const EL_W: Record<string, number> = { el: 44, deo: 100, kant: 80, boja: 62, cut: 84 };
export const elementCols = (hide: string[]) => partCols(hide.filter(c => c !== 'el')).flatMap(c => {
  const x = { ...c, w: EL_W[c.id] ?? c.w };
  return c.id === 'el' ? [{ ...x, t: () => 'Poz.' }] : c.id === 'deo' ? [x, { id: 'mat', t: () => 'Materijal', w: 120, v: (r: (string | number)[]) => r[0] }] : [x];
});

export interface CutListPdfOptions {
  parts: boolean; edge: boolean; tops: boolean; hw: boolean; worktopDepth: number; worktopThickness: number; date: Date;
  /** Boards left out and part-table columns hidden (Podešavanje izvoza). */
  skipBoards?: string[]; hideCols?: string[];
  /** Part lines per element, in element order (Podešavanje izvoza „Po elementu“). */
  byElement?: boolean;
  /** Document heading: „Krojna lista“, or „Radne ploče“ / „Okov i repro materijal“ for their own files. */
  heading?: string;
  /** The order reference and the saw shop it goes to (user 2026-12-04: no customer data, the chosen saw shop's name instead). */
  ref: string; to?: string;
}

export async function cutListPdf(project: Project, o: CutListPdfOptions): Promise<Uint8Array> {
  const heading = o.heading ?? 'Krojna lista';
  const pdf = await pdfWriter(`${heading} — ${o.to ? `${o.to} · ` : ''}${o.ref}`, A4.landscape);
  const { reg, bold, W, text, right, rule, room, table } = pdf;
  const u = project.unit, f = (mm: number) => format(mm, u);
  const parts = exportParts(generateParts(project), { skipBoards: o.skipBoards ?? [] }), merged = mergeParts(parts, o.byElement);
  const sheets = sheetEstimate(parts, project.materials, project.rules);
  const matName = (id: string) => project.materials[id]?.name ?? id;
  const pieces = parts.reduce((s, p) => s + p.qty, 0);

  text(o.to ? `${heading} za ${o.to}` : heading, M, 22, bold);
  right(o.date.toLocaleDateString('sr-Latn'), W - M, 10, reg, MUTED);
  pdf.y -= 20;
  const mm = `mere u ${u === 'mm' ? 'milimetrima' : 'centimetrima'}`;
  text([o.ref, o.parts || o.edge ? `${pieces} delova · ${mm}, gotove mere sa kantom` : o.tops ? mm : ''].filter(Boolean).join(' · '), M, 11, reg, MUTED);
  pdf.y -= 12; rule(INK, 1); pdf.y -= 22;

  const head = (t: string, extra?: string) => {
    room(70);
    text(t, M, 13, bold);
    if (extra) right(extra, W - M, 10, reg, MUTED);
    pdf.y -= 10;
  };
  const gap = () => { pdf.y -= 20; };

  if (o.parts && o.byElement) {
    // „Po elementu“: one table per element, as Krojna lista grouped by element
    const cols = elementCols(o.hideCols ?? []);
    for (const g of elementGroups(project, parts)) {
      head(g.title, `${g.rows.reduce((a, r) => a + Number(r[3]), 0)} kom`);
      table(cols.map((c, i) => ({ t: c.t(u), w: i === cols.length - 1 ? 0 : c.w, right: c.right, bold: c.bold })), g.rows.map((r, i) => cols.map(c => c.v(r, i, grainOf(project, r)))));
      gap();
    }
  } else if (o.parts) {
    // the same rows as the CSV for the saw program (engine cutListRows), one table per board
    const rows = cutListRows(merged, project.materials, u, project.rules).slice(1);
    for (const s of sheets) {
      const name = matName(s.materialId), mine = rows.filter(r => r[0] === name);
      if (!mine.length) continue;
      const grain = project.rules.followGrain && project.materials[s.materialId]?.grain;
      head(name, `${s.sheets.toLocaleString('sr-Latn')} ${s.sheets === 1 ? 'ploča' : s.sheets < 5 ? 'ploče' : 'ploča'} · ${mine.reduce((a, r) => a + Number(r[3]), 0)} kom`);
      const cols = partCols(o.hideCols ?? []);
      table(cols.map((c, i) => ({ t: c.t(u), w: i === cols.length - 1 ? 0 : c.w, right: c.right, bold: c.bold })), mine.map((r, i) => cols.map(c => c.v(r, i, !!grain))));
      gap();
    }
  }
  if (o.edge) {
    head('Kant za naručivanje');
    table([{ t: 'Kant', w: 300 }, { t: 'Debljina (mm)', w: 90, right: true }, { t: 'Za naručivanje (m)', w: 120, right: true, bold: true }, { t: '', w: 0 }],
      edgeTotals(parts, project.rules, project.materials).map(e => [e.edge.material, String(e.edge.thickness).replace('.', ','), e.orderMeters, '']));
    gap();
  }

  if (o.tops) {
    const tops = worktops(project, o.worktopDepth, o.worktopThickness), panels = wallPanels(project, o.worktopThickness, o.worktopDepth);
    if (tops.length || panels.length) {
      head('Radne ploče');
      table([{ t: 'Oznaka', w: 60, bold: true }, { t: 'Zid', w: 40 }, { t: `Dužina (${u})`, w: 70, right: true }, { t: `Dubina (${u})`, w: 70, right: true },
        { t: `Debljina (${u})`, w: 70, right: true }, { t: 'Izrezi i napomena', w: 0 }], [
        ...tops.map(t => [t.id, t.wallId, f(t.length), f(t.depth), f(t.thickness), [t.note, ...t.cutouts.map(c => `izrez ${c.kind === 'sink' ? 'sudopera' : 'ploča'} ${f(c.w)} × ${f(c.h)}, centar ${'centerFromLeft' in c ? `${f(c.centerFromLeft)} od levog kraja` : `${f(c.centerFromJoint)} od spoja`} / ${f(c.centerFromFront)} od prednje ivice`)].filter(Boolean).join(' · ')]),
        // worktop up the wall (Project.worktopOnWall): same board, stood on the worktop
        ...panels.map(z => [z.id, z.wallId, f(z.length), f(z.height), f(z.thickness), `radna ploča (zid), od radne ploče do ${f(z.z1)} od poda`]),
      ]);
      gap();
    }
  }

  if (o.hw) {
    head('Okov i repro materijal');
    table([{ t: 'Naziv', w: 330 }, { t: 'Količina', w: 70, right: true, bold: true }, { t: 'Jed.', w: 40 }, { t: 'Elementi', w: 0 }],
      hardware(project).map(h => [h.name, h.qty, h.unit, h.elementIds.join(' ')]));
  }
  return pdf.save();
}
