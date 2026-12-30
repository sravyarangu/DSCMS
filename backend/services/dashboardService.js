import InventoryItem from '../models/InventoryItem.js';
import StockTransaction from '../models/StockTransaction.js';

const spareOnly = { classification: 'spare_consumable' };

export async function getDashboardSummary() {
  const [inventory, approvals, reorder, importedReorder] = await Promise.all([
    InventoryItem.aggregate([
      {
        $group: {
          _id: null,
          totalInventoryItems: { $sum: 1 },
          availableStock: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$classification', 'spare_consumable'] },
                    { $eq: ['$approvalStatus', 'approved'] },
                  ],
                },
                { $max: [0, { $subtract: ['$availableQuantity', '$reservedQuantity'] }] },
                0,
              ],
            },
          },
        },
      },
    ]),
    StockTransaction.aggregate([
      { $match: { status: 'pending' } },
      { $count: 'pendingApprovals' },
    ]),
    InventoryItem.aggregate([
      { $match: { ...spareOnly, approvalStatus: 'approved' } },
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
    pendingApprovals: approvals[0]?.pendingApprovals || 0,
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
  const entries = await getDistribution({}, '$section');
  return { entries };
}

export async function getSectionDistribution(section) {
  if (section) {
    const entries = await getDistribution({ section }, '$system');
    return { sections: [], entries };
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
  const transactions = await StockTransaction.find({})
    .sort({ createdAt: -1 })
    .limit(10)
    .select('transactionType itemName quantity section system status createdAt')
    .lean();
  return transactions.map((transaction) => ({
    id: transaction._id.toString(),
    transactionType: transaction.transactionType,
    itemName: transaction.itemName,
    quantity: transaction.quantity,
    section: transaction.section,
    system: transaction.system,
    status: transaction.status,
    createdAt: transaction.createdAt,
  }));
}
