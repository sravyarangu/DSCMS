import { normalizeMasterDisplay, normalizeMasterValue } from '../utils/normalizeMasterValue.js';
import { isIso4217CurrencyCode } from '../utils/iso4217.js';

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
