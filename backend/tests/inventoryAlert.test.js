import assert from 'node:assert/strict';
import test from 'node:test';
import { createAlerts, getShelfLifeEndDate } from '../services/inventoryAlertService.js';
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
