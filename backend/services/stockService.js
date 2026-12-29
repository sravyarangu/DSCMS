import InventoryItem from '../models/InventoryItem.js';
import StockTransaction from '../models/StockTransaction.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

export async function getStockSnapshots(itemIds, session, section) {
  const query = InventoryItem.aggregate([
    {
      $match: {
        masterItem: { $in: itemIds },
        classification: 'spare_consumable',
        approvalStatus: 'approved',
        ...(section !== undefined && section !== null ? { section } : {}),
      },
    },
    {
      $group: {
        _id: '$masterItem',
        availableStock: { $sum: '$availableQuantity' },
        reservedStock: { $sum: '$reservedQuantity' },
      },
    },
  ]);
  if (session) query.session(session);
  const rows = await query;
  const snapshots = new Map(rows.map((row) => [row._id.toString(), {
    availableStock: row.availableStock,
    reservedStock: row.reservedStock,
  }]));
  return new Map(itemIds.map((id) => [
    id.toString(),
    snapshots.get(id.toString()) || { availableStock: 0, reservedStock: 0 },
  ]));
}

export async function ensureAvailableStock(lines, session, section) {
  const totals = new Map();
  for (const line of lines) {
    const id = line.item.toString();
    const current = totals.get(id) || { quantity: 0, item: line.item, itemCode: line.itemCode };
    current.quantity += line.quantity;
    totals.set(id, current);
  }
  const itemIds = [...totals.values()].map((entry) => entry.item);
  const snapshots = await getStockSnapshots(itemIds, session, section);
  for (const [id, { quantity, itemCode }] of totals) {
    const stock = snapshots.get(id);
    const issuable = Math.max(0, stock.availableStock - stock.reservedStock);
    if (quantity > issuable) {
      throw httpError(`Requested quantity exceeds available unreserved stock for item ${itemCode}.`, 409);
    }
  }
  return snapshots;
}

export async function consumeAvailableStock({
  session,
  item,
  quantity,
  userId,
  sourceField,
  sourceId,
  section,
}) {
  const stocks = await InventoryItem.find({
    masterItem: item._id,
    classification: 'spare_consumable',
    approvalStatus: 'approved',
    availableQuantity: { $gt: 0 },
    ...(section !== undefined && section !== null ? { section } : {}),
  }).sort({ section: 1, system: 1, location: 1, _id: 1 }).session(session);
  let remaining = quantity;

  for (const stock of stocks) {
    const available = Math.max(0, stock.availableQuantity - stock.reservedQuantity);
    if (available === 0) continue;
    const deduction = Math.min(available, remaining);
    const result = await InventoryItem.updateOne(
      { _id: stock._id, availableQuantity: stock.availableQuantity, reservedQuantity: stock.reservedQuantity },
      { $inc: { availableQuantity: -deduction } },
      { session },
    );
    if (result.modifiedCount !== 1) throw httpError('Stock changed during issue posting. Retry the operation.', 409);
    await StockTransaction.create([{
      transactionType: 'issue',
      item: stock._id,
      itemName: item.description,
      quantity: deduction,
      section: stock.section,
      system: stock.system,
      status: 'completed',
      performedBy: userId,
      [sourceField]: sourceId,
    }], { session });
    remaining -= deduction;
    if (remaining <= 0) break;
  }
  if (remaining > 0) throw httpError('Available unreserved stock is no longer sufficient to post this issue.', 409);
}
