// The order package for a saw shop (Krojna lista "Šta šaljem", Poređenje inquiries / split orders):
// CSV for the saw shop program, an Excel workbook and the cut-list PDF, from the same project data.
import { cutListRows, generateParts, hardware, mergeParts, PRESETS, toCsv, wallPanels, worktops, type Project } from 'engine';

export interface PackageParts { parts: boolean; tops: boolean; hw: boolean; labels?: boolean }

export const fileSlug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
/** What a saw shop sees instead of the project name (user 2026-12-04: the customer is the workshop's, not the saw shop's business —
 *  the name often holds the customer's surname). Same project = same reference, so the workshop matches deliveries. */
// A hash of the id, never a piece of it: ids can hold the name ("kuhinja-petrovic" gave "TROVIC").
export const orderRef = (p: Pick<Project, 'id'>) => {
  let h = 0x811c9dc5; // FNV-1a
  for (const ch of p.id) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return `Nalog ${h.toString(36).toUpperCase().padStart(6, '0').slice(-6)}`;
};

/** `to` = the saw shop's name, printed on the PDF instead of anything about the customer. */
export async function orderFiles(project: Project, what: PackageParts, base = `krojna-lista-${fileSlug(orderRef(project))}`, to?: string): Promise<File[]> {
  const ref = orderRef(project);
  const dims = PRESETS[project.presetId === 'none' ? 'workshop' : project.presetId];
  const rows = cutListRows(mergeParts(generateParts(project)), project.materials, project.unit, project.rules);
  const tops = worktops(project, dims.worktopDepth, dims.worktopThickness), hw = hardware(project);
  const files: File[] = [];
  if (what.parts) files.push(new File(['﻿' + toCsv(rows)], `${base}.csv`, { type: 'text/csv;charset=utf-8' }));
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  if (what.parts) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Krojna lista');
  if (what.tops && tops.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Ploča', 'Zid', 'Dužina', 'Dubina', 'Debljina', 'Napomena'],
    ...tops.map(t => [t.id, t.wallId, t.length, t.depth, t.thickness, t.note ?? '']),
    ...wallPanels(project, dims.worktopThickness, dims.worktopDepth).map(z => [z.id, z.wallId, z.length, z.height, z.thickness, `radna ploča (zid), do ${z.z1} od poda`])]), 'Radne ploče');
  if (what.hw) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Šifra', 'Naziv', 'Količina', 'Jedinica', 'Elementi'],
    ...hw.map(h => [h.sku, h.name, h.qty, h.unit, h.elementIds.join(', ')])]), 'Okov');
  if (wb.SheetNames.length) files.push(new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], `${base}.xlsx`,
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  if (what.parts || what.tops || what.hw) {
    const { cutListPdf } = await import('./cutListPdf');
    const bytes = await cutListPdf(project, { ...what, worktopDepth: dims.worktopDepth, worktopThickness: dims.worktopThickness, date: new Date(), ref, to });
    files.push(new File([bytes as Uint8Array<ArrayBuffer>], `${base}.pdf`, { type: 'application/pdf' }));
  }
  if (what.labels) {
    const { labelsPdf } = await import('./labelsPdf');
    files.push(new File([await labelsPdf(project, ref) as Uint8Array<ArrayBuffer>], `nalepnice-${fileSlug(ref)}.pdf`, { type: 'application/pdf' }));
  }
  return files;
}
