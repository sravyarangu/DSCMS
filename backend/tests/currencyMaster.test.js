import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import Currency from '../models/Currency.js';
import { createCurrencyImportTemplate, normalizeCurrencyInput, parseCurrencyCsv, parseCurrencyUpload, parseCurrencyWorkbook } from '../services/currencyImportService.js';
import { isIso4217CurrencyCode } from '../utils/iso4217.js';

test('currency master normalizes ISO code and stores a pending country-currency record', async () => {
  const record = new Currency({
    countryName: '  India ',
    code: 'inr',
    name: ' Indian Rupee ',
    symbol: ' ₹ ',
  });
  await record.validate();
  assert.equal(record.countryName, 'India');
  assert.equal(record.normalizedCountryName, 'india');
  assert.equal(record.code, 'INR');
  assert.equal(record.approvalStatus, 'pending');
  assert.equal(record.isActive, true);
});

test('currency master accepts ISO 4217 codes and rejects unknown codes', () => {
  assert.equal(isIso4217CurrencyCode('INR'), true);
  assert.equal(isIso4217CurrencyCode('USD'), true);
  assert.equal(isIso4217CurrencyCode('ABC'), false);
  assert.throws(() => normalizeCurrencyInput({
    countryName: 'Example',
    code: 'ABC',
    name: 'Example Currency',
    symbol: 'E',
  }), /valid ISO 4217/);
});

test('same currency code may be used by different countries but country-code pairs are unique', () => {
  const codeIndex = Currency.schema.indexes().find(([keys, options]) => (
    keys.normalizedCountryName === 1 && keys.code === 1 && options.unique
  ));
  assert.ok(codeIndex);
  assert.equal(Currency.schema.path('code').options.unique, undefined);
});

test('CSV import parses quoted fields and reports source row numbers', () => {
  const rows = parseCurrencyCsv(Buffer.from(
    '\uFEFFCountry Name,ISO 4217 Currency Code,Currency Name,Currency Symbol\r\n"Example, Republic",USD,US Dollar,"$ US"\r\n',
  ));
  assert.deepEqual(rows, [{
    rowNumber: 2,
    record: {
      countryName: 'Example, Republic',
      code: 'USD',
      name: 'US Dollar',
      symbol: '$ US',
    },
  }]);
});

test('CSV import rejects wrong headers, malformed widths and unclosed quotes', () => {
  assert.throws(() => parseCurrencyCsv(Buffer.from('Country,Currency\r\n')), /must start with these columns/);
  assert.throws(() => parseCurrencyCsv(Buffer.from(
    'Country Name,ISO 4217 Currency Code,Currency Name,Currency Symbol\r\nIndia,INR,Indian Rupee\n',
  )), /row 2 must contain exactly four columns/);
  assert.throws(() => parseCurrencyCsv(Buffer.from(
    'Country Name,ISO 4217 Currency Code,Currency Name,Currency Symbol\r\n"India,INR,Indian Rupee,₹\r\n',
  )), /unclosed quoted field/);
});

test('Excel currency template preserves approved header mapping and round-trips workbook rows', async () => {
  const buffer = await createCurrencyImportTemplate();
  const rows = await parseCurrencyWorkbook(buffer);
  assert.deepEqual(rows, []);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Country Currency');
  sheet.addRow(['Country Name', 'ISO 4217 Currency Code', 'Currency Name', 'Currency Symbol']);
  sheet.addRow(['India', 'INR', 'Indian Rupee', '₹']);
  const imported = await parseCurrencyWorkbook(Buffer.from(await workbook.xlsx.writeBuffer()));
  assert.deepEqual(imported, [{ rowNumber: 2, record: { countryName: 'India', code: 'INR', name: 'Indian Rupee', symbol: '₹' } }]);
  assert.deepEqual(await parseCurrencyUpload({ originalname: 'currency.xlsx', buffer: Buffer.from(await workbook.xlsx.writeBuffer()) }), imported);
});
