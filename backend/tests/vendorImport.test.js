import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import test from 'node:test';
import Vendor from '../models/Vendor.js';
import { createVendorImportTemplate, parseVendorWorkbook } from '../services/vendorImportService.js';

test('Vendor workbook template maps required Vendor Code and Vendor Name columns', async () => {
  const buffer = await createVendorImportTemplate();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  assert.deepEqual(workbook.worksheets[0].getRow(1).values.slice(1, 3), ['Vendor Code', 'Vendor Name']);
});

test('Vendor workbook parsing normalizes codes and reports required and duplicate rows', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Vendors');
  sheet.addRow(['Vendor Code', 'Vendor Name']);
  sheet.addRow([' acme-01 ', 'Acme']);
  sheet.addRow(['ACME-01', 'Duplicate']);
  sheet.addRow(['', 'Missing code']);
  const rows = await parseVendorWorkbook(Buffer.from(await workbook.xlsx.writeBuffer()));
  assert.deepEqual(rows.map(({ vendorCode }) => vendorCode), ['ACME-01', 'ACME-01', '']);
  assert.match(rows[1].errors.join(' '), /duplicated in this workbook/);
  assert.match(rows[2].errors.join(' '), /Vendor Code is required/);
});

test('Vendor persistence contract separates approval from activation', () => {
  assert.ok(Vendor.schema.path('vendorCode'));
  assert.ok(Vendor.schema.path('vendorName'));
  assert.ok(Vendor.schema.path('isActive'));
  assert.ok(Vendor.schema.path('approvalStatus'));
  assert.ok(Vendor.schema.path('approvedBy'));
  assert.ok(Vendor.schema.path('approvedAt'));
  const vendor = new Vendor({ vendorCode: 'NEW', vendorName: 'New Vendor' });
  assert.equal(vendor.approvalStatus, 'pending');
  assert.equal(vendor.isActive, false);
});
