import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import PurchaseOrder from '../models/PurchaseOrder.js';

function makePurchaseOrder(overrides = {}) {
  const id = () => new mongoose.Types.ObjectId();
  return new PurchaseOrder({
    poNumber: 'PO-100',
    itemDescription: 'Procured item',
    vendor: id(),
    currency: id(),
    indenter: id(),
    status: 'Active',
    poDate: new Date('2026-01-01T00:00:00.000Z'),
    procurementMode: 'Local',
    poAmountTot: 100,
    deliveryDate: new Date('2026-02-01T00:00:00.000Z'),
    createdBy: id(),
    updatedBy: id(),
    ...overrides,
  });
}

async function getValidationErrors(document) {
  try {
    await document.validate();
    return null;
  } catch (error) {
    return error.errors;
  }
}

test('Local purchase orders require only the TOT amount', async () => {
  assert.equal(await getValidationErrors(makePurchaseOrder()), null);
  assert.ok((await getValidationErrors(makePurchaseOrder({ poAmountTot: undefined }))).poAmountTot);
  assert.ok((await getValidationErrors(makePurchaseOrder({ poAmountFe: 10 }))).poAmountFe);
});

test('FE purchase orders require only the FE amount', async () => {
  const valid = makePurchaseOrder({
    procurementMode: 'FE',
    poAmountTot: undefined,
    poAmountFe: 25,
  });
  assert.equal(await getValidationErrors(valid), null);
  assert.ok((await getValidationErrors(makePurchaseOrder({
    procurementMode: 'FE',
    poAmountTot: undefined,
    poAmountFe: undefined,
  }))).poAmountFe);
  assert.ok((await getValidationErrors(makePurchaseOrder({
    procurementMode: 'FE',
    poAmountTot: 10,
    poAmountFe: 25,
  }))).poAmountTot);
});

test('purchase order status and procurement mode are restricted to configured values', async () => {
  assert.ok((await getValidationErrors(makePurchaseOrder({ status: 'Pending' }))).status);
  assert.ok((await getValidationErrors(makePurchaseOrder({ procurementMode: 'International' }))).procurementMode);
});
