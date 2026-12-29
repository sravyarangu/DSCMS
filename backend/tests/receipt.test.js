import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import Receipt from '../models/Receipt.js';

function makeReceipt(overrides = {}) {
  const id = () => new mongoose.Types.ObjectId();
  return new Receipt({
    receiptId: 'RCPT-00000001',
    receiptDate: new Date('2026-02-01T00:00:00.000Z'),
    purchaseOrder: id(),
    items: [{
      item: id(),
      itemCode: 'ITEM-1',
      itemDescription: 'Stored item description',
      unitOfMeasure: 'EA',
      quantity: 2,
      type: 'Consumable',
      storageLocation: id(),
      storageLocationName: 'Location A',
    }],
    status: 'Draft',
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

test('receipt drafts allow an empty item list but persist valid item references and snapshots', async () => {
  assert.equal(await getValidationErrors(makeReceipt()), null);
  assert.equal(await getValidationErrors(makeReceipt({ items: [] })), null);
});

test('receipt lines restrict types and require whole-unit quantities for assets', async () => {
  assert.ok((await getValidationErrors(makeReceipt({
    items: [{ ...makeReceipt().items[0].toObject(), type: 'Equipment' }],
  })))['items.0.type']);
  assert.ok((await getValidationErrors(makeReceipt({
    items: [{ ...makeReceipt().items[0].toObject(), type: 'Asset', quantity: 1.5 }],
  })))['items.0.quantity']);
});

test('receipt status is restricted to the authorization workflow', async () => {
  assert.equal(await getValidationErrors(makeReceipt({ status: 'Pending Approval' })), null);
  assert.equal(await getValidationErrors(makeReceipt({ status: 'Returned for Correction' })), null);
  assert.ok((await getValidationErrors(makeReceipt({ status: 'Posted without approval' }))).status);
});
