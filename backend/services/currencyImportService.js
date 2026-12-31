import { normalizeMasterDisplay, normalizeMasterValue } from '../utils/normalizeMasterValue.js';
import { isIso4217CurrencyCode } from '../utils/iso4217.js';
import ExcelJS from 'exceljs';

const IMPORT_HEADERS = [
  'Country Name',
  'ISO 4217 Currency Code',
  'Currency Name',
  'Currency Symbol',
];

function invalidCurrencyInput(message) {
  return Object.assign(new Error(message), { status: 400 });
}

export function parseCurrencyCsv(buffer) {
  const source = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && !field) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      if (character === '\r' && source[index + 1] === '\n') index += 1;
    } else {
      field += character;
    }
  }
  if (quoted) throw Object.assign(new Error('Currency CSV has an unclosed quoted field.'), { status: 400 });
  if (field || row.length) {
    row.push(field);
    if (row.some((cell) => cell.trim())) rows.push(row);
  }
  if (!rows.length || rows[0].length !== IMPORT_HEADERS.length
    || !IMPORT_HEADERS.every((header, index) => normalizeMasterDisplay(rows[0][index]) === header)) {
    throw Object.assign(new Error(`Currency CSV must start with these columns in order: ${IMPORT_HEADERS.join(', ')}.`), { status: 400 });
  }
  if (rows.length > 1001) {
    throw Object.assign(new Error('Currency CSV cannot contain more than 1,000 data rows.'), { status: 400 });
  }
  return rows.slice(1).map((cells, index) => {
    if (cells.length !== IMPORT_HEADERS.length) {
      throw Object.assign(new Error(`Currency CSV row ${index + 2} must contain exactly four columns.`), { status: 400 });
    }
    return {
      rowNumber: index + 2,
      record: {
        countryName: cells[0] || '',
        code: cells[1] || '',
        name: cells[2] || '',
        symbol: cells[3] || '',
      },
    };
  });
}

export async function parseCurrencyWorkbook(buffer) {
  const workbook = new ExcelJS.Workbook();
  try { await workbook.xlsx.load(buffer); } catch { throw Object.assign(new Error('Currency workbook is invalid or could not be read.'), { status: 400 }); }
  if (workbook.worksheets.length !== 1) throw Object.assign(new Error('Currency workbook must contain exactly one worksheet.'), { status: 400 });
  const worksheet = workbook.worksheets[0];
  const headers = worksheet.getRow(1).values.slice(1).map((value) => String(value || '').trim());
  if (headers.length !== IMPORT_HEADERS.length || !IMPORT_HEADERS.every((header, index) => headers[index] === header)) {
    throw Object.assign(new Error(`Currency workbook columns must be in this order: ${IMPORT_HEADERS.join(', ')}.`), { status: 400 });
  }
  if (worksheet.rowCount > 1001) throw Object.assign(new Error('Currency workbook cannot contain more than 1,000 data rows.'), { status: 400 });
  const rows = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const cells = IMPORT_HEADERS.map((_, index) => worksheet.getRow(rowNumber).getCell(index + 1).text || '');
    if (!cells.some((cell) => String(cell).trim())) continue;
    rows.push({ rowNumber, record: { countryName: cells[0], code: cells[1], name: cells[2], symbol: cells[3] } });
  }
  return rows;
}

export async function parseCurrencyUpload(file) {
  return /\.xlsx$/i.test(file.originalname) ? parseCurrencyWorkbook(file.buffer) : parseCurrencyCsv(file.buffer);
}

export async function createCurrencyImportTemplate() {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Country Currency');
  worksheet.addRow(IMPORT_HEADERS);
  worksheet.views = [{ state: 'frozen', ySplit: 1 }];
  worksheet.autoFilter = { from: 'A1', to: 'D1' };
  worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B5B' } };
  [24, 28, 26, 20].forEach((width, index) => { worksheet.getColumn(index + 1).width = width; });
  const guidance = [
    'MANDATORY. Enter the official country name.',
    'MANDATORY. Enter the ISO 4217 three-letter code, such as INR or USD.',
    'MANDATORY. Enter the currency name used for this country.',
    'MANDATORY. Enter the currency symbol. The import validates the ISO code and rejects duplicate country-code pairs.',
  ];
  guidance.forEach((text, index) => { worksheet.getCell(1, index + 1).note = { texts: [{ text }], author: 'DSCMS' }; });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function normalizeCurrencyInput(input) {
  const countryName = normalizeMasterDisplay(input?.countryName);
  const code = normalizeMasterDisplay(input?.code).toUpperCase();
  const name = normalizeMasterDisplay(input?.name);
  const symbol = normalizeMasterDisplay(input?.symbol);
  if (!countryName) throw invalidCurrencyInput('Country Name is required.');
  if (countryName.length > 120) throw invalidCurrencyInput('Country Name cannot exceed 120 characters.');
  if (!isIso4217CurrencyCode(code)) throw invalidCurrencyInput('Enter a valid ISO 4217 three-letter currency code.');
  if (!name) throw invalidCurrencyInput('Currency Name is required.');
  if (name.length > 120) throw invalidCurrencyInput('Currency Name cannot exceed 120 characters.');
  if (!symbol) throw invalidCurrencyInput('Currency Symbol is required.');
  if (symbol.length > 32) throw invalidCurrencyInput('Currency Symbol cannot exceed 32 characters.');
  return {
    countryName,
    normalizedCountryName: normalizeMasterValue(countryName),
    code,
    name,
    symbol,
  };
}
