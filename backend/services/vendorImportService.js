import ExcelJS from 'exceljs';

export const VENDOR_IMPORT_HEADERS = ['Vendor Code', 'Vendor Name'];

export async function parseVendorWorkbook(buffer) {
  const workbook = new ExcelJS.Workbook();
  try { await workbook.xlsx.load(buffer); } catch { throw Object.assign(new Error('Vendor workbook is invalid or could not be read.'), { status: 400 }); }
  if (workbook.worksheets.length !== 1) throw Object.assign(new Error('The Vendor workbook must contain one worksheet.'), { status: 400 });
  const sheet = workbook.worksheets[0];
  const headers = sheet.getRow(1).values.slice(1, 3).map((value) => String(value || '').trim());
  if (headers.length !== 2 || headers.some((value, index) => value !== VENDOR_IMPORT_HEADERS[index])) {
    throw Object.assign(new Error(`Vendor workbook columns must be: ${VENDOR_IMPORT_HEADERS.join(', ')}.`), { status: 400 });
  }
  const rows = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const code = String(sheet.getRow(rowNumber).getCell(1).text || '').trim().toUpperCase();
    const name = String(sheet.getRow(rowNumber).getCell(2).text || '').trim();
    if (!code && !name) continue;
    const errors = [];
    if (!code) errors.push('Vendor Code is required.');
    if (!name) errors.push('Vendor Name is required.');
    rows.push({ rowNumber, vendorCode: code, vendorName: name, errors });
  }
  if (rows.length > 1000) throw Object.assign(new Error('Vendor workbook cannot exceed 1,000 records.'), { status: 400 });
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.vendorCode)) row.errors.push('Vendor Code is duplicated in this workbook.');
    seen.add(row.vendorCode);
  }
  return rows;
}

export async function createVendorImportTemplate() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Vendors');
  sheet.addRow(VENDOR_IMPORT_HEADERS);
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B5B' } };
  sheet.getColumn(1).width = 24; sheet.getColumn(2).width = 42;
  sheet.getCell('A1').note = 'MANDATORY. Unique vendor identifier; duplicate codes are rejected.';
  sheet.getCell('B1').note = 'MANDATORY. Official vendor name.';
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
