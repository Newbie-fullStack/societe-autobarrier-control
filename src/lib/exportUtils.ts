import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportRowsToExcel(
  fileName: string,
  sheetName: string,
  rows: Array<Record<string, string | number>>,
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}

export interface PdfReportConfig {
  title: string;
  subtitle: string;
  fileName: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  summaryLines?: Array<{ label: string; value: string }>;
}

export function exportTableToPdf(config: PdfReportConfig): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Industrial Navy Header Band
  doc.setFillColor(15, 42, 68); // #0F2A44
  doc.rect(0, 0, 210, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('AUTOBARRIER CONTROL SARL', 14, 13);
  doc.setFontSize(10);
  doc.setTextColor(249, 115, 22); // #F97316
  doc.text('Inspection · Contrôle Qualité · Placement Industriel · RC Tanger N° 173815', 14, 20);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.text(config.title, 14, 41);
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(config.subtitle, 14, 47);

  autoTable(doc, {
    startY: 53,
    head: [config.columns],
    body: config.rows,
    theme: 'grid',
    headStyles: { fillColor: [15, 42, 68], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.2, textColor: [30, 41, 59] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  if (config.summaryLines && config.summaryLines.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
    let y = finalY + 10;
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    for (const item of config.summaryLines) {
      doc.text(`${item.label}: ${item.value}`, 14, y);
      y += 6;
    }
  }

  doc.save(`${config.fileName}.pdf`);
}
