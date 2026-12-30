import assert from 'node:assert/strict';
import test from 'node:test';
import Currency from '../models/Currency.js';
import { normalizeCurrencyInput, parseCurrencyCsv } from '../services/currencyImportService.js';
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
