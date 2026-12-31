import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import test from 'node:test';
import {
  approveCurrency,
  approveVendor,
  importCurrencies,
  importVendors,
  previewCurrencyImport,
  previewVendorImport,
  updateVendor,
} from '../controllers/masterDataController.js';
import Currency from '../models/Currency.js';
import User from '../models/User.js';
import Vendor from '../models/Vendor.js';
import { getPurchaseOrderOptions } from '../services/purchaseOrderService.js';
import { createCurrencyImportTemplate } from '../services/currencyImportService.js';
import { createVendorImportTemplate } from '../services/vendorImportService.js';

function queryResult(rows) {
  return { select() { return this; }, sort() { return this; }, lean: async () => rows };
}

function responseCapture() {
  return { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

async function workbookWithRow(templateBuffer, values) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(templateBuffer);
  workbook.worksheets[0].addRow(values);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test('Currency and Vendor imports flow through status rules into Purchase Order options', async () => {
  const originals = {
    currencyFind: Currency.find,
    currencyFindById: Currency.findById,
    currencyInsertMany: Currency.insertMany,
    vendorFind: Vendor.find,
    vendorFindById: Vendor.findById,
    vendorInsertMany: Vendor.insertMany,
    userFind: User.find,
    startSession: mongoose.startSession,
  };
  const currencies = new Map();
  const vendors = new Map();
  const users = [{ _id: new mongoose.Types.ObjectId(), userId: 'U001', name: 'Indenter', isActive: true }];
  try {
    Currency.find = (filter = {}) => {
      let rows = [...currencies.values()];
      if (filter.isActive !== undefined) rows = rows.filter((row) => row.isActive === filter.isActive);
      if (filter.approvalStatus) rows = rows.filter((row) => row.approvalStatus === filter.approvalStatus);
      if (filter.$or) rows = rows.filter((row) => filter.$or.some((entry) => row.normalizedCountryName === entry.normalizedCountryName && row.code === entry.code));
      return queryResult(rows);
    };
    Currency.insertMany = async (rows) => rows.map((row) => {
      const record = new Currency({ ...row, _id: new mongoose.Types.ObjectId() });
      record.save = async () => { currencies.set(String(record._id), record); return record; };
      currencies.set(String(record._id), record);
      return record;
    });
    Currency.findById = async (id) => currencies.get(String(id)) || null;
    Vendor.find = (filter = {}) => {
      let rows = [...vendors.values()];
      if (filter.isActive !== undefined) rows = rows.filter((row) => row.isActive === filter.isActive);
      if (filter.approvalStatus) rows = rows.filter((row) => row.approvalStatus === filter.approvalStatus);
      if (filter.vendorCode?.$in) rows = rows.filter((row) => filter.vendorCode.$in.includes(row.vendorCode));
      return queryResult(rows);
    };
    Vendor.insertMany = async (rows) => rows.map((row) => {
      const record = new Vendor({ ...row, _id: new mongoose.Types.ObjectId() });
      vendors.set(String(record._id), record);
      return record;
    });
    Vendor.findById = async (id) => {
      const record = vendors.get(String(id));
      if (record) record.save = async () => { vendors.set(String(record._id), record); return record; };
      return record || null;
    };
    User.find = () => queryResult(users);
    mongoose.startSession = async () => ({ withTransaction: async (callback) => callback(), endSession: async () => {} });

    const currencyBuffer = await workbookWithRow(await createCurrencyImportTemplate(), ['India', 'INR', 'Indian Rupee', '₹']);
    const currencyPreview = responseCapture();
    await previewCurrencyImport({ file: { originalname: 'currency.xlsx', buffer: currencyBuffer } }, currencyPreview);
    assert.equal(currencyPreview.body.data.records[0].record.countryName, 'India');
    assert.equal(currencyPreview.body.data.records[0].record.code, 'INR');
    assert.equal(currencyPreview.body.data.records[0].record.name, 'Indian Rupee');
    assert.equal(currencyPreview.body.data.records[0].record.symbol, '₹');
    const currencyResponse = responseCapture();
    await importCurrencies({ file: { originalname: 'currency.xlsx', buffer: currencyBuffer }, user: { _id: users[0]._id } }, currencyResponse);
    assert.equal(currencyResponse.statusCode, 201);
    const importedCurrency = [...currencies.values()][0];
    assert.equal(importedCurrency.countryName, 'India');
    assert.equal(importedCurrency.name, 'Indian Rupee');
    assert.equal(importedCurrency.code, 'INR');
    assert.equal(importedCurrency.symbol, '₹');
    assert.equal(importedCurrency.approvalStatus, 'pending');
    assert.equal(importedCurrency.isActive, true);
    const repeatedCurrencyResponse = responseCapture();
    await importCurrencies({ file: { originalname: 'currency.xlsx', buffer: currencyBuffer }, user: { _id: users[0]._id } }, repeatedCurrencyResponse);
    assert.equal(repeatedCurrencyResponse.body.data.skippedExisting, 1);

    const approvalResponse = responseCapture();
    await approveCurrency({ params: { id: String(importedCurrency._id) }, user: { _id: users[0]._id } }, approvalResponse);
    assert.equal(approvalResponse.body.data.currency.approvalStatus, 'approved');

    const vendorBuffer = await workbookWithRow(await createVendorImportTemplate(), ['ACME-01', 'Acme Instruments']);
    const vendorPreview = responseCapture();
    await previewVendorImport({ file: { originalname: 'vendors.xlsx', buffer: vendorBuffer } }, vendorPreview);
    assert.equal(vendorPreview.body.data.rows[0].vendorCode, 'ACME-01');
    assert.equal(vendorPreview.body.data.rows[0].vendorName, 'Acme Instruments');
    assert.deepEqual(vendorPreview.body.data.rows[0].errors, []);
    const vendorResponse = responseCapture();
    await importVendors({ file: { originalname: 'vendors.xlsx', buffer: vendorBuffer }, user: { _id: users[0]._id } }, vendorResponse);
    assert.equal(vendorResponse.statusCode, 201);
    const importedVendor = [...vendors.values()][0];
    assert.equal(importedVendor.isActive, false);
    assert.equal(importedVendor.approvalStatus, 'pending');
    assert.deepEqual((await getPurchaseOrderOptions()).vendors, []);
    const vendorApprovalResponse = responseCapture();
    await approveVendor({ params: { id: String(importedVendor._id) }, user: { _id: users[0]._id } }, vendorApprovalResponse);
    assert.equal(vendorApprovalResponse.body.data.vendor.approvalStatus, 'approved');
    assert.deepEqual((await getPurchaseOrderOptions()).vendors, []);
    const vendorActivationResponse = responseCapture();
    await updateVendor({ params: { id: String(importedVendor._id) }, body: { isActive: true }, user: { _id: users[0]._id } }, vendorActivationResponse);
    assert.equal(vendorActivationResponse.body.data.vendor.isActive, true);
    const duplicateVendorResponse = responseCapture();
    await importVendors({ file: { originalname: 'vendors.xlsx', buffer: vendorBuffer }, user: { _id: users[0]._id } }, duplicateVendorResponse);
    assert.equal(duplicateVendorResponse.statusCode, 422);
    assert.equal(vendors.size, 1);

    currencies.set('inactive-approved', new Currency({ countryName: 'Example', code: 'USD', name: 'Dollar', symbol: '$', isActive: false, approvalStatus: 'approved' }));
    currencies.set('pending-active', new Currency({ countryName: 'Example', code: 'EUR', name: 'Euro', symbol: '€', isActive: true, approvalStatus: 'pending' }));
    vendors.set('inactive-vendor', new Vendor({ vendorCode: 'OFF', vendorName: 'Inactive Vendor', isActive: false, approvalStatus: 'approved' }));
    vendors.set('pending-vendor', new Vendor({ vendorCode: 'WAIT', vendorName: 'Pending Vendor', isActive: true, approvalStatus: 'pending' }));
    const options = await getPurchaseOrderOptions();
    assert.deepEqual(options.currencies.map(({ code }) => code), ['INR']);
    assert.deepEqual(options.vendors.map(({ vendorCode }) => vendorCode), ['ACME-01']);
  } finally {
    Currency.find = originals.currencyFind;
    Currency.findById = originals.currencyFindById;
    Currency.insertMany = originals.currencyInsertMany;
    Vendor.find = originals.vendorFind;
    Vendor.findById = originals.vendorFindById;
    Vendor.insertMany = originals.vendorInsertMany;
    User.find = originals.userFind;
    mongoose.startSession = originals.startSession;
  }
});
