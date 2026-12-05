// lib/exportTable.ts: download a table as Excel (.xlsx) or PDF. Libraries load only when a button is clicked.
export type ExportFormat = 'xlsx' | 'pdf';
export interface ExportSpec {
  title: string;               // e.g. "Participants: Copenhagen Shakha"
  subtitle?: string;           // e.g. the active filters
  filename: string;            // without extension
  columns: string[];
  rows: (string | number | null | undefined)[][];
}

const cell = (v: unknown) => (v === null || v === undefined ? '' : v);
const stamp = () => new Date().toISOString().slice(0, 10);
export const safeName = (s: string) => s.replace(/[^\w\-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');

export async function exportTable(format: ExportFormat, spec: ExportSpec): Promise<void> {
  const rows = spec.rows.map((r) => r.map(cell));
  const file = `${safeName(spec.filename)}-${stamp()}`;

  if (format === 'xlsx') {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.aoa_to_sheet([spec.columns, ...rows]);
    ws['!cols'] = spec.columns.map((c, i) => ({
      wch: Math.min(40, Math.max(c.length, ...rows.map((r) => String(r[i] ?? '').length)) + 2),
    }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: spec.columns.length - 1 } }) };
    const info = XLSX.utils.aoa_to_sheet([[spec.title], [spec.subtitle || ''], [`Created ${stamp()}`], ['Contains personal data. Handle under GDPR.']]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    XLSX.utils.book_append_sheet(wb, info, 'Info');
    XLSX.writeFile(wb, `${file}.xlsx`);
    return;
  }

  const { default: jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ orientation: spec.columns.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  doc.setFontSize(14);
  doc.text(spec.title, 40, 40);
  doc.setFontSize(9);
  doc.setTextColor(90);
  if (spec.subtitle) doc.text(spec.subtitle, 40, 56);
  doc.text(`Created ${stamp()}`, 40, spec.subtitle ? 69 : 56);
  autoTable(doc, {
    head: [spec.columns],
    body: rows.map((r) => r.map(String)),
    startY: 80,
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [180, 88, 10] },
    margin: { left: 40, right: 40 },
  });
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Page ${i} of ${pages}`, doc.internal.pageSize.getWidth() - 40, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
  }
  doc.save(`${file}.pdf`);
}
