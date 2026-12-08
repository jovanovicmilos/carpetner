// The order package for a saw shop (Krojna lista "Šta šaljem" / Podešavanje izvoza, Poređenje inquiries / split orders), from the same project data.
import { cutListRows, edgeTotals, exportParts, generateParts, hardware, mergeParts, PRESETS, toCsv, wallPanels, worktops, type ExportSettings, type Project } from 'engine';
import type { CutListPdfOptions } from './cutListPdf';

export const fileSlug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
/** What a saw shop sees instead of the project name (user 2026-12-04: the customer is the workshop's, not the saw shop's business —
 *  the name often holds the customer's surname). Same project = same reference, so the workshop matches deliveries. */
// A hash of the id, never a piece of it: ids can hold the name ("kuhinja-petrovic" gave "TROVIC").
export const orderRef = (p: Pick<Project, 'id'>) => {
  let h = 0x811c9dc5; // FNV-1a
  for (const ch of p.id) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return `Nalog ${h.toString(36).toUpperCase().padStart(6, '0').slice(-6)}`;
};

/** The files for `s` (Podešavanje izvoza, user 2026-12-04): krojna lista PDF + Excel (parts and / or edging, chosen boards and
 *  columns), the saw-program CSV (chosen boards, always every column), worktops and hardware in their own PDFs, labels.
 *  `to` = the saw shop's name, printed on the PDFs instead of anything about the customer. */
export async function orderFiles(project: Project, set: ExportSettings, base = `krojna-lista-${fileSlug(orderRef(project))}`, to?: string): Promise<File[]> {
  const s = set.byElement ? { ...set, hideCols: set.hideCols.filter(c => c !== 'el') } : set; // per element: the Elementi column is the point
  const ref = orderRef(project), slug = fileSlug(ref);
  const dims = PRESETS[project.presetId === 'none' ? 'workshop' : project.presetId];
  const parts = exportParts(generateParts(project), s);
  const rows = cutListRows(mergeParts(parts, s.byElement), project.materials, project.unit, project.rules);
  const pdfFile = async (o: Pick<CutListPdfOptions, 'parts' | 'edge' | 'tops' | 'hw' | 'heading'>, name: string) => {
    const { cutListPdf } = await import('./cutListPdf');
    const bytes = await cutListPdf(project, { ...o, skipBoards: s.skipBoards, hideCols: s.hideCols, byElement: s.byElement, worktopDepth: dims.worktopDepth, worktopThickness: dims.worktopThickness, date: new Date(), ref, to });
    return new File([bytes as Uint8Array<ArrayBuffer>], name, { type: 'application/pdf' });
  };
  const files: File[] = [];
  const cutting = parts.length > 0 && (s.parts || s.edge);
  if (cutting) {
    files.push(await pdfFile({ parts: s.parts, edge: s.edge, tops: false, hw: false }, `${base}.pdf`));
    const XLSX = await import('xlsx'), { partCols, elementCols, elementGroups, grainOf } = await import('./cutListPdf');
    const wb = XLSX.utils.book_new(), cols = partCols(s.hideCols), u = project.unit;
    if (s.parts && s.byElement) { // „Po elementu“: a title row per element, then its lines (as the PDF)
      const ec = elementCols(s.hideCols);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([ec.map(c => c.t(u)),
        ...elementGroups(project, parts).flatMap(g => [[g.title], ...g.rows.map((r, i) => ec.map(c => c.v(r, i, grainOf(project, r)))), []])]), 'Krojna lista');
    } else if (s.parts) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Ploča', ...cols.map(c => c.t(u))],
      ...rows.slice(1).map((r, i) => [r[0], ...cols.map(c => c.v(r, i, !!(project.rules.followGrain && Object.values(project.materials).find(m => m.name === r[0])?.grain)))])]), 'Krojna lista');
    if (s.edge) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Kant', 'Debljina (mm)', 'Za naručivanje (m)'],
      ...edgeTotals(parts, project.rules, project.materials).map(e => [e.edge.material, e.edge.thickness, e.orderMeters])]), 'Kant');
    files.push(new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], `${base}.xlsx`,
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }
  if (s.parts && parts.length) files.push(new File(['\uFEFF' + toCsv(rows)], `${base}.csv`, { type: 'text/csv;charset=utf-8' }));
  if (s.tops && (worktops(project, dims.worktopDepth, dims.worktopThickness).length || wallPanels(project, dims.worktopThickness, dims.worktopDepth).length))
    files.push(await pdfFile({ parts: false, edge: false, tops: true, hw: false, heading: 'Radne ploče' }, `radne-ploce-${slug}.pdf`));
  if (s.hw && hardware(project).length) files.push(await pdfFile({ parts: false, edge: false, tops: false, hw: true, heading: 'Okov i repro materijal' }, `okov-${slug}.pdf`));
  if (s.labels && parts.length) {
    const { labelsPdf } = await import('./labelsPdf');
    files.push(new File([await labelsPdf(project, ref, s.skipBoards) as Uint8Array<ArrayBuffer>], `nalepnice-${slug}.pdf`, { type: 'application/pdf' }));
  }
  return files;
}
