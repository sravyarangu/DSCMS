import Approval from '../models/Approval.js';
import Equipment from '../models/Equipment.js';
import InventoryItem from '../models/InventoryItem.js';
import Item from '../models/Item.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import Receipt from '../models/Receipt.js';
import StockTransaction from '../models/StockTransaction.js';
import StorageLocation from '../models/StorageLocation.js';
import { reserveSequenceRange } from './counterService.js';
import { runMongoTransaction } from '../utils/runMongoTransaction.js';
import { assertRecordOwnerOrAdministrator } from '../utils/recordAuthorization.js';

const MAX_ASSET_PLACEHOLDERS_PER_RECEIPT = 1000;

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function receiptQuery(query) {
  return query
    .populate({
      path: 'purchaseOrder',
      select: 'poNumber itemDescription vendor currency indenter',
      populate: [
        { path: 'vendor', select: 'vendorCode vendorName' },
        { path: 'currency', select: 'code name' },
        { path: 'indenter', select: 'userId name' },
      ],
    })
    .populate('createdBy', 'userId name')
    .populate('updatedBy', 'userId name')
    .populate('submittedBy', 'userId name')
    .populate('approvedBy', 'userId name')
    .populate('postedBy', 'userId name');
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatId(prefix, sequence) {
  return `${prefix}-${String(sequence).padStart(8, '0')}`;
}

async function buildReceiptItems(inputItems, actor) {
  if (!Array.isArray(inputItems)) throw httpError('Receipt items must be provided as a list.', 400);
  const itemIds = [...new Set(inputItems.map((item) => item.itemId))];
  const locationIds = [...new Set(inputItems.map((item) => item.storageLocationId))];
  const locationFilter = actor.role === 'Administrative'
    ? { _id: { $in: locationIds }, isActive: true }
    : { _id: { $in: locationIds }, isActive: true, section: actor.section };
  const [items, locations] = await Promise.all([
    Item.find({ _id: { $in: itemIds }, isActive: true }).select('itemCode description unitOfMeasure itemType'),
    StorageLocation.find(locationFilter).select('name section system'),
  ]);
  const itemById = new Map(items.map((item) => [item._id.toString(), item]));
  const locationById = new Map(locations.map((location) => [location._id.toString(), location]));

  return inputItems.map((line) => {
    const item = itemById.get(line.itemId);
    if (!item) throw httpError('Select an active item from the configured item records.', 400);
    const location = locationById.get(line.storageLocationId);
    if (!location) throw httpError('Select an active storage location from the configured records.', 400);
    const quantity = Number(line.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) throw httpError('Receipt item quantity must be greater than zero.', 400);
    if (item.itemType === 'Asset' && !Number.isInteger(quantity)) {
      throw httpError('Asset receipt quantities must be whole numbers.', 400);
    }
    return {
      item: item._id,
      itemCode: item.itemCode,
      itemDescription: item.description,
      unitOfMeasure: item.unitOfMeasure,
      quantity,
      type: item.itemType,
      storageLocation: location._id,
      storageLocationName: location.name,
      remarks: (line.remarks || '').trim(),
    };
  });
}

async function normalizeReceipt(body, actor) {
  const purchaseOrder = await PurchaseOrder.findOne({ _id: body.purchaseOrderId, status: 'Active' }).select('_id');
  if (!purchaseOrder) throw httpError('Select an active purchase order from the configured records.', 400);
  return {
    receiptDate: body.receiptDate,
    purchaseOrder: purchaseOrder._id,
    rvNumber: (body.rvNumber || '').trim(),
    rvDate: body.rvDate || undefined,
    pcNumber: (body.pcNumber || '').trim(),
    pcDate: body.pcDate || undefined,
    remarks: (body.remarks || '').trim(),
    items: await buildReceiptItems(body.items || [], actor),
  };
}

async function findReceiptOrThrow(id, session) {
  const query = Receipt.findById(id);
  if (session) query.session(session);
  const receipt = await query;
  if (!receipt) throw httpError('Receipt not found.', 404);
  return receipt;
}

async function ensureDraft(receipt) {
  if (!['Draft', 'Returned for Correction'].includes(receipt.status)) {
    throw httpError('Only draft or returned receipts can be changed or submitted.', 409);
  }
}

export async function getReceiptOptions(actor) {
  const locationFilter = actor.role === 'Administrative' || actor.role === 'Read-only/Auditor'
    ? { isActive: true }
    : { isActive: true, section: actor.section };
  const [purchaseOrders, items, storageLocations] = await Promise.all([
    PurchaseOrder.find({ status: 'Active' })
      .select('poNumber itemDescription vendor currency indenter')
      .populate('vendor', 'vendorCode vendorName')
      .populate('currency', 'code name')
      .populate('indenter', 'userId name')
      .sort({ poDate: -1 })
      .lean(),
    Item.find({ isActive: true }).select('itemCode description unitOfMeasure itemType thresholdLevel').sort({ itemCode: 1 }).lean(),
    StorageLocation.find(locationFilter).select('locationCode name section system').sort({ locationCode: 1 }).lean(),
  ]);
  return {
    purchaseOrders,
    items,
    storageLocations,
  };
}

export async function listReceipts(search = '', actor) {
  if (typeof search !== 'string' || search.length > 200) {
    throw httpError('Search text must be 200 characters or fewer.', 400);
  }
  const query = {};
  if (search.trim()) {
    const expression = new RegExp(escapeRegex(search.trim()), 'i');
    const purchaseOrders = await PurchaseOrder.find({ poNumber: expression }).select('_id').lean();
    query.$or = [
      { receiptId: expression },
      { rvNumber: expression },
      { purchaseOrder: { $in: purchaseOrders.map((purchaseOrder) => purchaseOrder._id) } },
    ];
  }
  const receipts = await receiptQuery(Receipt.find(query).sort({ createdAt: -1 })).lean();
  if (['Administrative', 'Read-only/Auditor'].includes(actor.role)) return receipts;
  const allowedLocations = new Set((await StorageLocation.find({ isActive: true, section: actor.section }).distinct('_id')).map(String));
  return receipts.filter((receipt) => receipt.items.length > 0
    && receipt.items.every((line) => allowedLocations.has(line.storageLocation.toString())));
}

export async function getReceiptById(id, actor) {
  const receipt = await receiptQuery(Receipt.findById(id)).lean();
  if (!receipt) throw httpError('Receipt not found.', 404);
  if (actor && !['Administrative', 'Read-only/Auditor'].includes(actor.role)) {
    const allowedLocations = new Set((await StorageLocation.find({ isActive: true, section: actor.section }).distinct('_id')).map(String));
    if (!receipt.items.length || !receipt.items.every((line) => allowedLocations.has(line.storageLocation.toString()))) {
      throw httpError('Receipt not found.', 404);
    }
  }
  return receipt;
}

export async function createReceipt(body, actor) {
  const normalized = await normalizeReceipt(body, actor);
  const sequence = await reserveSequenceRange('receipt');
  const receipt = await Receipt.create({
    ...normalized,
    receiptId: formatId('RCPT', sequence),
    createdBy: actor._id,
    updatedBy: actor._id,
  });
  return getReceiptById(receipt._id);
}

export async function updateReceipt(id, body, actor) {
  const normalized = await normalizeReceipt(body, actor);
  const receipt = await findReceiptOrThrow(id);
  assertRecordOwnerOrAdministrator(receipt, actor._id, actor.role, 'receipt');
  await ensureDraft(receipt);
  Object.assign(receipt, normalized, { updatedBy: actor._id });
  await receipt.save();
  return getReceiptById(receipt._id);
}

export async function submitReceipt(id, userId, role) {
  await runMongoTransaction(async (session) => {
    const receipt = await findReceiptOrThrow(id, session);
    assertRecordOwnerOrAdministrator(receipt, userId, role, 'receipt');
    await ensureDraft(receipt);
    if (!receipt.items.length) throw httpError('Add at least one receipt item before submission.', 400);
    receipt.status = 'Pending Approval';
    receipt.submittedBy = userId;
    receipt.submittedAt = new Date();
    receipt.approvedBy = undefined;
    receipt.approvedAt = undefined;
    receipt.approvalRemarks = '';
    receipt.updatedBy = userId;
    await receipt.save({ session });
    await Approval.create([{
      module: 'Receipt',
      reference: receipt._id,
      action: 'submitted',
      actor: userId,
    }], { session });
  });
  return getReceiptById(id);
}

async function decideReceipt(id, userId, decision, comments = '') {
  await runMongoTransaction(async (session) => {
    const receipt = await findReceiptOrThrow(id, session);
    if (receipt.status !== 'Pending Approval') throw httpError('Only pending receipts can be decided.', 409);
    if (receipt.submittedBy?.toString() === userId.toString()) {
      throw httpError('The receipt submitter cannot approve or reject the same receipt.', 403);
    }
    if (!['approved', 'rejected', 'returned'].includes(decision)) {
      throw new TypeError('Unsupported receipt decision.');
    }
    receipt.status = decision === 'approved' ? 'Approved'
      : decision === 'rejected' ? 'Rejected' : 'Returned for Correction';
    receipt.approvedBy = userId;
    receipt.approvedAt = new Date();
    receipt.approvalRemarks = comments.trim();
    receipt.updatedBy = userId;
    await receipt.save({ session });
    await Approval.create([{
      module: 'Receipt',
      reference: receipt._id,
      action: decision,
      actor: userId,
      comments: comments.trim(),
    }], { session });
  });
  return getReceiptById(id);
}

export function approveReceipt(id, userId, comments) {
  return decideReceipt(id, userId, 'approved', comments);
}

export function rejectReceipt(id, userId, comments) {
  return decideReceipt(id, userId, 'rejected', comments);
}

export function returnReceipt(id, userId, comments) {
  return decideReceipt(id, userId, 'returned', comments);
}

async function receiveConsumable(session, receipt, receiptLine, userId) {
  const item = await Item.findById(receiptLine.item).session(session);
  const location = await StorageLocation.findById(receiptLine.storageLocation).session(session);
  if (!item || !location) throw httpError('A receipt item or storage location is no longer available.', 409);
  let stock = await InventoryItem.findOne({
    masterItem: item._id,
    storageLocation: location._id,
    classification: 'spare_consumable',
  }).session(session);

  if (!stock) {
    const legacyStocks = await InventoryItem.find({
      itemName: item.description,
      location: location.name,
      classification: 'spare_consumable',
    }).limit(2).session(session);
    if (legacyStocks.length > 1) {
      throw httpError('Multiple legacy stock records match this item and location. Resolve them before posting the receipt.', 409);
    }
    [stock] = legacyStocks;
  }

  if (stock) {
    if (stock.approvalStatus !== 'approved') {
      throw httpError('The matching stock record is not approved for receipt posting.', 409);
    }
    if (stock.section !== location.section || stock.system !== location.system) {
      throw httpError('The matching stock record has a different section or system than the selected storage location.', 409);
    }
    stock.masterItem = item._id;
    stock.storageLocation = location._id;
    stock.availableQuantity += receiptLine.quantity;
    await stock.save({ session });
  } else {
    [stock] = await InventoryItem.create([{
      section: location.section,
      system: location.system,
      itemName: item.description,
      classification: 'spare_consumable',
      location: location.name,
      masterItem: item._id,
      storageLocation: location._id,
      availableQuantity: receiptLine.quantity,
      reservedQuantity: 0,
      minimumStock: item.thresholdLevel,
      approvalStatus: 'approved',
    }], { session });
  }

  await StockTransaction.create([{
    transactionType: 'receipt',
    item: stock._id,
    sourceReceipt: receipt._id,
    itemName: item.description,
    quantity: receiptLine.quantity,
    section: location.section,
    system: location.system,
    status: 'completed',
    performedBy: userId,
  }], { session });
}

async function createEquipmentPlaceholders(session, receipt, receiptLine) {
  const item = await Item.findById(receiptLine.item).session(session);
  if (!item) throw httpError('A receipt item is no longer available.', 409);
  const location = await StorageLocation.findById(receiptLine.storageLocation).session(session);
  if (!location) throw httpError('A receipt storage location is no longer available.', 409);
  const quantity = receiptLine.quantity;
  const firstSequence = await reserveSequenceRange('equipment', quantity, session);
  const equipment = [];
  for (let index = 0; index < quantity; index += 1) {
    equipment.push({
      equipmentId: formatId('EQ', firstSequence + index),
      purchaseOrder: receipt.purchaseOrder,
      receipt: receipt._id,
      item: item._id,
      itemCode: item.itemCode,
      storageLocation: location._id,
      mainCategory: item.mainCategory,
      subcategory: item.subcategory,
      count: 1,
    });
  }
  if (equipment.length) await Equipment.insertMany(equipment, { session, ordered: true });
}

export async function postReceipt(id, userId) {
  await runMongoTransaction(async (session) => {
    const receipt = await findReceiptOrThrow(id, session);
    if (receipt.status !== 'Approved') throw httpError('Only approved receipts can be posted.', 409);
    if (receipt.submittedBy?.toString() === userId.toString()) {
      throw httpError('The receipt submitter cannot post the same receipt.', 403);
    }
    if (receipt.approvedBy?.toString() === userId.toString()) {
      throw httpError('The receipt approver cannot post the same receipt.', 403);
    }
    const assetUnits = receipt.items.reduce(
      (total, line) => total + (line.type === 'Asset' ? line.quantity : 0),
      0,
    );
    if (!Number.isSafeInteger(assetUnits) || assetUnits > MAX_ASSET_PLACEHOLDERS_PER_RECEIPT) {
      throw httpError(`A receipt can create at most ${MAX_ASSET_PLACEHOLDERS_PER_RECEIPT} equipment placeholders in one posting operation.`, 400);
    }
    const purchaseOrder = await PurchaseOrder.findById(receipt.purchaseOrder).session(session);
    if (!purchaseOrder) throw httpError('The linked purchase order no longer exists.', 409);

    for (const receiptLine of receipt.items) {
      if (receiptLine.type === 'Consumable') {
        await receiveConsumable(session, receipt, receiptLine, userId);
      } else {
        await createEquipmentPlaceholders(session, receipt, receiptLine);
      }
    }

    receipt.status = 'Posted';
    receipt.postedBy = userId;
    receipt.postedAt = new Date();
    receipt.updatedBy = userId;
    await receipt.save({ session });
    await Approval.create([{
      module: 'Receipt',
      reference: receipt._id,
      action: 'posted',
      actor: userId,
    }], { session });
  });
  return getReceiptById(id);
}
