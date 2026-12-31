import assert from 'node:assert/strict';
import test from 'node:test';
import { createAlerts, engineerMatchesInventoryAssignment, getInventoryAlertRecipientIds, getShelfLifeEndDate, groupLowStockAlerts } from '../services/inventoryAlertService.js';
import { parseShelfLifeDuration } from '../services/shelfLifeService.js';

test('calculates shelf life from purchase date and supports common duration units', () => {
  assert.equal(
    getShelfLifeEndDate({ purchaseDate: '2015-01-01', serviceShelfLife: '15 years' }).toISOString(),
    '2030-01-01T00:00:00.000Z',
  );
  assert.equal(
    getShelfLifeEndDate({ purchaseDate: '2024-01-31', serviceShelfLife: '1 month' }).toISOString(),
    '2024-02-29T00:00:00.000Z',
  );
  assert.equal(getShelfLifeEndDate({ purchaseDate: '2020-01-01', serviceShelfLife: '10' }), null);
  assert.equal(getShelfLifeEndDate({ serviceShelfLife: '15 years' }), null);
  assert.deepEqual(parseShelfLifeDuration('2 wks'), { amount: 2, unit: 'weeks' });
});

test('creates low-stock and 30-day shelf-life warnings and surfaces unusable duration data', () => {
  const now = new Date('2029-12-02T12:00:00.000Z');
  const alerts = createAlerts([
    {
      _id: 'control-record',
      importId: 'import-1',
      system: 'Control',
      subsystem: 'Cryo',
      itemName: 'Valve',
      spareQty: 1,
      minimumSpareQty: 2,
      poRef: 'PO-01',
      purchaseDate: '2015-01-01',
      serviceShelfLife: '15 years',
    },
    {
      _id: 'unparseable',
      importId: 'import-1',
      system: 'Control',
      itemName: 'Unknown duration',
      spareQty: undefined,
      minimumSpareQty: 1,
      serviceShelfLife: 'approx. ten years',
    },
  ], now);
  assert.deepEqual(alerts.map(({ dedupeKey }) => dedupeKey), [
    'low-stock:control-record',
    'shelf-life:control-record',
    'shelf-life-duration:unparseable',
  ]);
  assert.match(alerts[0].message, /1 spare\(s\).*minimum of 2/);
  assert.match(alerts[1].message, /2030-01-01.*30 day\(s\) remaining/);
  assert.match(alerts[2].message, /expiry was not guessed/);
});

test('groups unresolved low-stock alerts by System and Sub System with stable dedupe keys', () => {
  const records = [
    { _id: 'a', system: 'Control', subsystem: 'Cryo', itemName: 'Valve', spareQty: 0 },
    { _id: 'b', system: 'Control', subsystem: 'Cryo', itemName: 'Pump', spareQty: 1 },
    { _id: 'c', system: 'Control', subsystem: 'Avionics', itemName: 'Relay', spareQty: 0 },
  ];
  const grouped = groupLowStockAlerts(records.map(({ _id }) => ({ dedupeKey: `low-stock:${_id}`, recordId: _id })), records);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].dedupeKey, 'low-stock-group:control:cryo');
  assert.equal(grouped[0].recordIds.length, 2);
  assert.match(grouped[0].message, /2 item\(s\).*Valve: 0 available; Pump: 1 available/);
});

test('routes inventory alerts only to Engineers assigned to the record System and Sub System', () => {
  const record = { system: 'Control System', subsystem: 'Cryo' };
  assert.equal(engineerMatchesInventoryAssignment({ assignedSystems: ['control system'], assignedSubSystems: ['CRYO'] }, record), true);
  assert.equal(engineerMatchesInventoryAssignment({ assignedSystems: ['Control System'], assignedSubSystems: ['Valve'] }, record), false);
  assert.equal(engineerMatchesInventoryAssignment({ assignedSystems: ['Instrumentation'] }, record), false);
  assert.equal(engineerMatchesInventoryAssignment({ assignedSystems: [{ name: 'Control System' }], assignedSubSystems: [] }, record), true);
});

test('routes grouped low-stock notifications to matching active Engineers and explicit custodians only', () => {
  const alertRecords = [
    { _id: 'item-a', system: 'Control System', subsystem: 'Cryo', custodianUser: 'custodian-id' },
    { _id: 'item-b', system: 'Control System', subsystem: 'Cryo' },
  ];
  const engineers = [
    { _id: 'assigned-id', assignedSystems: ['Control System'], assignedSubSystems: ['Cryo'] },
    { _id: 'custodian-id', assignedSystems: [], assignedSubSystems: [] },
    { _id: 'wrong-subsystem', assignedSystems: ['Control System'], assignedSubSystems: ['Avionics'] },
    { _id: 'wrong-system', assignedSystems: ['Instrumentation'], assignedSubSystems: ['Cryo'] },
  ];
  assert.deepEqual(getInventoryAlertRecipientIds(alertRecords, engineers), ['assigned-id', 'custodian-id']);
});

test('reports missing posted receipt dates instead of calculating an installation-year estimate', () => {
  const alerts = createAlerts([{
    _id: 'missing-receipt',
    importId: 'import-1',
    system: 'Control',
    itemName: 'Pump',
    serviceShelfLife: '15 years',
    yearOfInstallation: '2020',
    poRef: 'PO-MISSING',
  }], new Date('2029-12-02T12:00:00.000Z'));
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].dedupeKey, 'shelf-life-purchase-date:missing-receipt');
  assert.match(alerts[0].message, /no posted Receipt date/);
});

test('surfaces shelf-life durations that cannot produce a valid date', () => {
  const alerts = createAlerts([{
    _id: 'invalid-expiry',
    importId: 'import-1',
    system: 'Control',
    itemName: 'Pump',
    serviceShelfLife: '999999999 years',
    purchaseDate: '2020-01-01',
  }], new Date('2029-12-02T12:00:00.000Z'));
  assert.equal(alerts[0].dedupeKey, 'shelf-life-duration:invalid-expiry');
  assert.match(alerts[0].message, /cannot be calculated/);
});
