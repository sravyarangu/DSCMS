import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import ConsumableIssue from '../models/ConsumableIssue.js';
import EquipmentIssue from '../models/EquipmentIssue.js';

function getIds() {
  return {
    user: new mongoose.Types.ObjectId(),
    item: new mongoose.Types.ObjectId(),
    equipment: new mongoose.Types.ObjectId(),
  };
}

function makeEquipmentIssue(overrides = {}) {
  const ids = getIds();
  return new EquipmentIssue({
    requestId: 'EIQ-00000001',
    requestDate: new Date('2026-02-01T00:00:00.000Z'),
    requestedBy: ids.user,
    approvedBy: new mongoose.Types.ObjectId(),
    purpose: 'Equipment required for work',
    equipment: [{
      equipment: ids.equipment,
      equipmentId: 'EQ-00000001',
      itemCode: 'ASSET-1',
    }],
    createdBy: ids.user,
    updatedBy: ids.user,
    ...overrides,
  });
}

function makeConsumableIssue(overrides = {}) {
  const ids = getIds();
  return new ConsumableIssue({
    requestId: 'CIS-00000001',
    requestDate: new Date('2026-02-01T00:00:00.000Z'),
    requestedBy: ids.user,
    approvedBy: new mongoose.Types.ObjectId(),
    item: ids.item,
    itemCode: 'CONSUMABLE-1',
    itemDescription: 'Stored consumable description',
    unitOfMeasure: 'EA',
    availableStock: 8,
    reservedStock: 2,
    quantity: 3,
    purpose: 'Consumable required for work',
    createdBy: ids.user,
    updatedBy: ids.user,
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

test('equipment issues persist identified equipment lines and restrict workflow status', async () => {
  assert.equal(await getValidationErrors(makeEquipmentIssue()), null);
  assert.equal(await getValidationErrors(makeEquipmentIssue({ status: 'Pending Approval' })), null);
  assert.equal(await getValidationErrors(makeEquipmentIssue({ status: 'Returned for Correction' })), null);
  assert.ok((await getValidationErrors(makeEquipmentIssue({ status: 'Issued' }))).status);
  assert.ok((await getValidationErrors(makeEquipmentIssue({
    equipment: [{ equipment: new mongoose.Types.ObjectId(), itemCode: 'ASSET-1' }],
  })))['equipment.0.equipmentId']);
});

test('consumable issues require valid stock snapshots, positive quantities and workflow status', async () => {
  assert.equal(await getValidationErrors(makeConsumableIssue()), null);
  assert.equal(await getValidationErrors(makeConsumableIssue({ status: 'Pending Approval' })), null);
  assert.equal(await getValidationErrors(makeConsumableIssue({ status: 'Returned for Correction' })), null);
  assert.ok((await getValidationErrors(makeConsumableIssue({ quantity: 0 }))).quantity);
  assert.ok((await getValidationErrors(makeConsumableIssue({ status: 'Issued' }))).status);
});
