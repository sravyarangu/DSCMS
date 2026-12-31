import { generateReport } from '../services/reportService.js';
import ExcelJS from 'exceljs';

export async function download(request, response) {
  const report = await generateReport(request.params.reportId, request.user, request.query);
  if (request.query.format === 'json') {
    return response.json({ success: true, data: {
      organization: 'SDSC SHAR',
      title: report.title,
      columns: report.headers,
      rows: report.rows,
      totalRows: report.totalRows,
      matchedRows: report.matchedRows,
      dateFilteringAvailable: report.dateFilteringAvailable,
      locationFilteringAvailable: report.locationFilteringAvailable,
    } });
  }
  if (request.query.format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'DSCMS';
    const sheet = workbook.addWorksheet(report.title.slice(0, 31));
    sheet.mergeCells(1, 1, 1, report.headers.length);
    sheet.getCell(1, 1).value = 'SATISH DHAWAN SPACE CENTRE (SDSC SHAR)';
    sheet.getCell(1, 1).alignment = { horizontal: 'center' };
    sheet.getCell(1, 1).font = { bold: true, size: 15, color: { argb: 'FF12325F' } };
    sheet.mergeCells(2, 1, 2, report.headers.length);
    sheet.getCell(2, 1).value = report.title;
    sheet.getCell(2, 1).alignment = { horizontal: 'center' };
    sheet.getCell(2, 1).font = { bold: true, size: 12 };
    sheet.addRow([]);
    const header = sheet.addRow(report.headers);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF123A70' } };
    header.alignment = { vertical: 'middle', wrapText: true };
    for (const row of report.rows) sheet.addRow(row);
    sheet.views = [{ state: 'frozen', ySplit: 4 }];
    sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + report.rows.length, column: report.headers.length } };
    sheet.columns.forEach((column) => { column.width = Math.min(34, Math.max(14, ...column.values.map((value) => String(value ?? '').length + 2))); });
    const buffer = await workbook.xlsx.writeBuffer();
    const filename = report.filename.replace(/\.csv$/i, '.xlsx');
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
    });
    return response.send(Buffer.from(buffer));
  }
  response.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${report.filename}"`,
  });
  return response.send(report.content);
}
