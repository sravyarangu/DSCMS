import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import test from 'node:test';
import InventoryItem from '../models/InventoryItem.js';
import ItemIssueRequest from '../models/ItemIssueRequest.js';
import StockTransaction from '../models/StockTransaction.js';
import EquipmentIssue from '../models/EquipmentIssue.js';
import ConsumableIssue from '../models/ConsumableIssue.js';
import InventoryImport from '../models/InventoryImport.js';
import Receipt from '../models/Receipt.js';
import Currency from '../models/Currency.js';
import Vendor from '../models/Vendor.js';
import SystemMaster from '../models/SystemMaster.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import HealthCondition from '../models/HealthCondition.js';
import { getDashboardSummary } from '../services/dashboardService.js';

function fieldValue(record, field) {
  const key = field.slice(1);
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

function evaluate(expression, record) {
  if (typeof expression === 'string' && expression.startsWith('$')) return fieldValue(record, expression);
  if (Array.isArray(expression)) return expression.map((entry) => evaluate(entry, record));
  if (!expression || typeof expression !== 'object') return expression;
  if ('$type' in expression) {
    const value = evaluate(expression.$type, record);
    return value === undefined ? 'missing' : value instanceof mongoose.Types.ObjectId ? 'objectId' : typeof value;
  }
  if ('$eq' in expression) {
    const [left, right] = evaluate(expression.$eq, record);
    return left === right;
  }
  if ('$and' in expression) return expression.$and.every((part) => evaluate(part, record));
  if ('$cond' in expression) {
    const [condition, yes, no] = expression.$cond;
    return evaluate(condition, record) ? evaluate(yes, record) : evaluate(no, record);
  }
  if ('$subtract' in expression) {
    const [left, right] = evaluate(expression.$subtract, record);
    return (left ?? 0) - (right ?? 0);
  }
  if ('$max' in expression) return Math.max(...evaluate(expression.$max, record).map((value) => value ?? 0));
  if ('$ifNull' in expression) {
    const [value, fallback] = evaluate(expression.$ifNull, record);
    return value ?? evaluate(fallback, record);
  }
  return expression;
}

test('dashboard available stock counts eligible stock once and subtracts reservations', async () => {
  const originalAggregate = InventoryItem.aggregate;
  const models = [StockTransaction, ItemIssueRequest, EquipmentIssue, ConsumableIssue, Receipt, InventoryItem, InventoryImport, Currency, Vendor, SystemMaster, SubsystemMaster, HealthCondition];
  const originalCounts = models.map((model) => model.countDocuments);
  const pendingCounts = new Map([[ItemIssueRequest, 2], [Receipt, 1], [Currency, 1]]);
  const aggregatePipelines = [];
  const importId = new mongoose.Types.ObjectId();
  const fixtures = [
    { classification: 'spare_consumable', approvalStatus: 'approved', availableQuantity: 10, reservedQuantity: 4 },
    { classification: 'spare_consumable', approvalStatus: 'approved', availableQuantity: 8, reservedQuantity: 0 },
    { classification: 'in_service', approvalStatus: 'approved', availableQuantity: 90, reservedQuantity: 0 },
    { classification: 'spare_consumable', approvalStatus: 'pending', availableQuantity: 50, reservedQuantity: 0 },
    { section: 'Control System', importId, spareQty: 3, availableQuantity: 30, reservedQuantity: 2 },
    { section: 'Instrumentation', importId, spareQty: 100, availableQuantity: 0, reservedQuantity: 0 },
  ];
  try {
    InventoryItem.aggregate = async (pipeline) => {
      aggregatePipelines.push(pipeline);
      if (!pipeline.some((stage) => stage.$group?.availableStock)) return [];
      const expression = pipeline.find((stage) => stage.$group?.availableStock).$group.availableStock.$sum;
      return [{ _id: null, totalInventoryItems: fixtures.length, availableStock: fixtures.reduce((sum, item) => sum + evaluate(expression, item), 0) }];
    };
    models.forEach((model) => { model.countDocuments = async () => pendingCounts.get(model) || 0; });
    const summary = await getDashboardSummary();
    assert.deepEqual(summary, {
      totalInventoryItems: 6,
      availableStock: 17,
      pendingApprovals: 4,
      reorderAlerts: 0,
    });
    const standardStockAlerts = aggregatePipelines.find((pipeline) => pipeline[0]?.$match?.classification === 'spare_consumable');
    const importedStockAlerts = aggregatePipelines.find((pipeline) => pipeline[0]?.$match?.section === 'Control System');
    assert.deepEqual(standardStockAlerts[0].$match.importId, { $exists: false });
    assert.equal(importedStockAlerts[0].$match.approvalStatus, 'approved');
  } finally {
    InventoryItem.aggregate = originalAggregate;
    models.forEach((model, index) => { model.countDocuments = originalCounts[index]; });
  }
});
