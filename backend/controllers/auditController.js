import AuditLog from '../models/AuditLog.js';
import { generateReport } from '../services/reportService.js';
import ExcelJS from 'exceljs';

export async function listAuditLogs(request, response) {
  const limit = Math.min(Number.parseInt(request.query.limit, 10) || 100, 500);
  const filter = {};
  if (request.query.module) filter.module = request.query.module;
  if (request.query.recordId) filter.recordId = request.query.recordId;
  const records = await AuditLog.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('userId', 'userId name')
    .lean();
  return response.json({ success: true, data: { auditLogs: records } });
}

export async function exportAuditLogs(request, response) {
  const report = await generateReport('audit-trail', request.user, request.query);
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
    const sheet = workbook.addWorksheet('Audit Trail');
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
    report.rows.forEach((row) => sheet.addRow(row));
    sheet.views = [{ state: 'frozen', ySplit: 4 }];
    sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + report.rows.length, column: report.headers.length } };
    sheet.columns.forEach((column) => { column.width = Math.min(34, Math.max(14, ...column.values.map((value) => String(value ?? '').length + 2))); });
    const buffer = await workbook.xlsx.writeBuffer();
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${report.filename.replace(/\.csv$/i, '.xlsx')}"`,
    });
    return response.send(Buffer.from(buffer));
  }
  response.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${report.filename}"`,
  });
  return response.send(report.content);
}
