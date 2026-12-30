import assert from 'node:assert/strict';
import test from 'node:test';
import { serializeReportCsv } from '../services/reportService.js';

test('serializes CSV with quote escaping and spreadsheet formula protection', () => {
  const csv = serializeReportCsv(['Name', 'Value'], [
    ['A, "B"', '=1+1'],
    ['Second row', 2],
  ]);
  assert.equal(csv, '\uFEFFName,Value\r\n"A, ""B""",\'=1+1\r\nSecond row,2\r\n');
});
