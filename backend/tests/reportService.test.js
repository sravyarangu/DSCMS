import assert from 'node:assert/strict';
import test from 'node:test';
import { filterReportRows, serializeReportCsv } from '../services/reportService.js';

test('serializes CSV with quote escaping and spreadsheet formula protection', () => {
  const csv = serializeReportCsv(['Name', 'Value'], [
    ['A, "B"', '=1+1'],
    ['Second row', 2],
  ]);
  assert.equal(csv, '\uFEFFName,Value\r\n"A, ""B""",\'=1+1\r\nSecond row,2\r\n');
});

test('filters report records by search text and inclusive date range', () => {
  const headers = ['Date', 'Item', 'Status'];
  const rows = [
    [new Date('2026-04-01T12:00:00Z'), 'Cryo Valve', 'Active'],
    [new Date('2026-04-30T23:59:00Z'), 'Pump Assembly', 'Inactive'],
    [new Date('2026-05-01T00:00:00Z'), 'Cryo Relay', 'Active'],
  ];
  const filtered = filterReportRows(headers, rows, 0, {
    search: 'cryo', fromDate: '2026-04-01', toDate: '2026-04-30',
  });
  assert.equal(filtered.totalRows, 3);
  assert.equal(filtered.matchedRows, 1);
  assert.equal(filtered.rows[0][1], 'Cryo Valve');
});

test('filters location-tag reports by the selected location', () => {
  const result = filterReportRows(['Item', 'Location'], [
    ['Valve', 'Cryo Bay'],
    ['Pump', 'Test Stand'],
  ], undefined, { location: 'cryo' });
  assert.deepEqual(result.rows, [['Valve', 'Cryo Bay']]);
  assert.equal(result.matchedRows, 1);
});

test('rejects invalid and unsupported report date ranges', () => {
  assert.throws(() => filterReportRows(['Date'], [], 0, { fromDate: '2026-02-30' }), /valid calendar date/);
  assert.throws(() => filterReportRows(['Date'], [], 0, { fromDate: '2026-05-02', toDate: '2026-05-01' }), /on or before/);
  assert.throws(() => filterReportRows(['Item'], [], undefined, { toDate: '2026-05-01' }), /not available for this current stock summary/);
});

test('adds SDSC SHAR report metadata before the CSV table when requested', () => {
  const csv = serializeReportCsv(['Item'], [['Valve']], { title: 'SDSC SHAR - Items', generatedAt: new Date('2026-05-01T00:00:00Z') });
  assert.match(csv, /Satish Dhawan Space Centre \(SDSC SHAR\)/);
  assert.match(csv, /Digital Spare and Consumables Management System/);
  assert.match(csv, /Item\r\nValve/);
});
