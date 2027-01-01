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
    const header = sheet.addRow(report.headers);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF123A70' } };
    header.alignment = { vertical: 'middle', wrapText: true };
    for (const row of report.rows) sheet.addRow(row.map((value) => value === null || value === undefined || value === '' ? '-' : value));
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1 + report.rows.length, column: report.headers.length } };
    sheet.columns.forEach((column) => {
      const maxLength = Math.max(14, ...column.values.map((value) => String(value ?? '').length + 2));
      column.width = Math.min(80, maxLength);
      column.alignment = { vertical: 'top', wrapText: true };
    });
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
