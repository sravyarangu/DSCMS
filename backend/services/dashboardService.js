import InventoryItem from '../models/InventoryItem.js';
import StockTransaction from '../models/StockTransaction.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import Receipt from '../models/Receipt.js';
import ItemIssueRequest from '../models/ItemIssueRequest.js';
import EquipmentIssue from '../models/EquipmentIssue.js';
import ConsumableIssue from '../models/ConsumableIssue.js';
import InventoryImport from '../models/InventoryImport.js';
import Currency from '../models/Currency.js';
import Vendor from '../models/Vendor.js';
import SystemMaster from '../models/SystemMaster.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import HealthCondition from '../models/HealthCondition.js';

const spareOnly = { classification: 'spare_consumable' };

export async function getDashboardSummary() {
  const [inventory, approvals, reorder, importedReorder] = await Promise.all([
    InventoryItem.aggregate([
      {
        $group: {
          _id: null,
          totalInventoryItems: { $sum: 1 },
          availableStock: { $sum: { $cond: [
            { $and: [{ $eq: [{ $type: '$importId' }, 'missing'] }, { $eq: ['$classification', 'spare_consumable'] }, { $eq: ['$approvalStatus', 'approved'] }] },
            { $max: [0, { $subtract: ['$availableQuantity', '$reservedQuantity'] }] },
            { $cond: [{ $and: [{ $eq: [{ $type: '$importId' }, 'objectId'] }, { $eq: ['$section', 'Control System'] }] }, { $ifNull: ['$spareQty', 0] }, 0] },
          ] } },
        },
      },
    ]),
    Promise.all([
      StockTransaction.countDocuments({ status: 'pending' }),
      ItemIssueRequest.countDocuments({ status: 'Pending Approval' }),
      EquipmentIssue.countDocuments({ status: 'Pending Approval' }),
      ConsumableIssue.countDocuments({ status: 'Pending Approval' }),
      Receipt.countDocuments({ status: 'Pending Approval' }),
      InventoryItem.countDocuments({ approvalStatus: 'pending' }),
      InventoryImport.countDocuments({ status: 'pending_approval' }),
      Currency.countDocuments({ approvalStatus: 'pending' }),
      Vendor.countDocuments({ approvalStatus: 'pending' }),
      SystemMaster.countDocuments({ approvalStatus: 'pending' }),
      SubsystemMaster.countDocuments({ approvalStatus: 'pending' }),
      HealthCondition.countDocuments({ approvalStatus: 'pending' }),
    ]).then((counts) => counts.reduce((total, count) => total + count, 0)),
    InventoryItem.aggregate([
      { $match: { ...spareOnly, approvalStatus: 'approved', importId: { $exists: false } } },
      {
        $match: {
          $expr: {
            $lte: [
              { $max: [0, { $subtract: ['$availableQuantity', '$reservedQuantity'] }] },
              { $ifNull: ['$reorderLevel', '$minimumStock'] },
            ],
          },
        },
      },
      { $count: 'reorderAlerts' },
    ]),
    InventoryItem.aggregate([
      {
        $match: {
          section: 'Control System',
          importId: { $exists: true },
          approvalStatus: 'approved',
          spareQty: { $type: 'number' },
          minimumSpareQty: { $type: 'number' },
        },
      },
      { $match: { $expr: { $lte: ['$spareQty', '$minimumSpareQty'] } } },
      { $count: 'reorderAlerts' },
    ]),
  ]);
  return {
    totalInventoryItems: inventory[0]?.totalInventoryItems || 0,
    availableStock: inventory[0]?.availableStock || 0,
    pendingApprovals: approvals || 0,
    reorderAlerts: (reorder[0]?.reorderAlerts || 0) + (importedReorder[0]?.reorderAlerts || 0),
  };
}

async function getDistribution(match, groupField) {
  const rows = await InventoryItem.aggregate([
    { $match: match },
    { $group: { _id: groupField, itemCount: { $sum: 1 } } },
    { $sort: { itemCount: -1, _id: 1 } },
  ]);
  const total = rows.reduce((sum, row) => sum + row.itemCount, 0);
  return rows.map(({ _id, itemCount }) => ({
    name: _id,
    itemCount,
    percentage: total ? Number(((itemCount / total) * 100).toFixed(1)) : 0,
  }));
}

export async function getInventoryDistribution() {
  const [entries, rows] = await Promise.all([
    getDistribution({}, '$system'),
    InventoryItem.aggregate([
      { $group: { _id: { system: '$system', subsystem: '$subsystem' }, itemCount: { $sum: 1 } } },
      { $sort: { '_id.system': 1, '_id.subsystem': 1 } },
    ]),
  ]);
  return { entries, systems: rows.map(({ _id, itemCount }) => ({ system: _id.system, subsystem: _id.subsystem || '', itemCount })) };
}

export async function getSectionDistribution(section) {
  if (section) {
    const [entries, subsystems] = await Promise.all([
      getDistribution({ section }, '$system'),
      InventoryItem.aggregate([
        { $match: { section } },
        { $group: { _id: { system: '$system', subsystem: '$subsystem' }, itemCount: { $sum: 1 } } },
        { $sort: { '_id.system': 1, '_id.subsystem': 1 } },
      ]),
    ]);
    return { sections: [], entries, subsystems: subsystems.map(({ _id, itemCount }) => ({ system: _id.system, subsystem: _id.subsystem || '', itemCount })) };
  }

  const rows = await InventoryItem.aggregate([
    { $group: { _id: { section: '$section', system: '$system' }, itemCount: { $sum: 1 } } },
  ]);
  const sectionTotals = new Map();
  for (const row of rows) {
    const name = row._id.section;
    sectionTotals.set(name, (sectionTotals.get(name) || 0) + row.itemCount);
  }
  const total = [...sectionTotals.values()].reduce((sum, count) => sum + count, 0);
  const sections = ['Process', 'Instrumentation', 'Control System'].map((name) => {
    const itemCount = sectionTotals.get(name) || 0;
    const sectionRows = rows.filter((row) => row._id.section === name);
    return {
      name,
      itemCount,
      percentage: total ? Number(((itemCount / total) * 100).toFixed(1)) : 0,
      entries: sectionRows.map((row) => ({
        name: row._id.system,
        itemCount: row.itemCount,
        percentage: itemCount ? Number(((row.itemCount / itemCount) * 100).toFixed(1)) : 0,
      })),
    };
  });
  return { sections, entries: [] };
}

export async function getRecentTransactions() {
  const [transactions, purchaseOrders, receipts, requests] = await Promise.all([
    StockTransaction.find({ transactionType: { $ne: 'receipt' } })
      .sort({ createdAt: -1 }).limit(8)
      .select('transactionType itemName quantity section system status createdAt sourceIssueRequest')
      .lean(),
    PurchaseOrder.find({}).sort({ createdAt: -1 }).limit(5)
      .select('poNumber itemDescription status createdAt').lean(),
    Receipt.find({}).sort({ updatedAt: -1 }).limit(5)
      .select('receiptId status items createdAt updatedAt').lean(),
    ItemIssueRequest.find({}).sort({ updatedAt: -1 }).limit(5)
      .select('requestId system subsystem status items createdAt updatedAt').lean(),
  ]);
  const activity = [
    ...transactions.map((entry) => ({
      id: `transaction:${entry._id}`, eventType: entry.transactionType,
      title: `${entry.transactionType.replaceAll('_', ' ')} recorded`,
      description: `${entry.itemName} · ${entry.quantity} unit(s)`, reference: entry.sourceIssueRequest ? 'Item issue' : '',
      quantity: entry.quantity, section: entry.section, system: entry.system, status: entry.status, createdAt: entry.createdAt,
    })),
    ...purchaseOrders.map((entry) => ({
      id: `purchase-order:${entry._id}`, eventType: 'purchase-order', title: 'Purchase Order created',
      description: entry.itemDescription, reference: entry.poNumber, status: entry.status, createdAt: entry.createdAt,
    })),
    ...receipts.map((entry) => ({
      id: `receipt:${entry._id}`, eventType: 'receipt', title: `Receipt ${entry.status.toLowerCase()}`,
      description: `${entry.items.length} line item(s)`, reference: entry.receiptId, quantity: entry.items.reduce((sum, item) => sum + item.quantity, 0),
      status: entry.status, createdAt: entry.updatedAt || entry.createdAt,
    })),
    ...requests.map((entry) => ({
      id: `item-request:${entry._id}`, eventType: 'item-request', title: `Item Issue Request ${entry.status.toLowerCase()}`,
      description: `${entry.items.length} item(s) · ${entry.system}${entry.subsystem ? ` / ${entry.subsystem}` : ''}`,
      reference: entry.requestId, status: entry.status, createdAt: entry.updatedAt || entry.createdAt,
    })),
  ];
  return activity.sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt)).slice(0, 10);
}
