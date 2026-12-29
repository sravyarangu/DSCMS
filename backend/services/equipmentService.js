import Equipment from '../models/Equipment.js';
import Item from '../models/Item.js';
import ItemCategory from '../models/ItemCategory.js';
import ItemSubcategory from '../models/ItemSubcategory.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import Receipt from '../models/Receipt.js';
import StorageLocation from '../models/StorageLocation.js';
import { reserveSequenceRange } from './counterService.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function equipmentQuery(query) {
  return query
    .populate('purchaseOrder', 'poNumber itemDescription')
    .populate('receipt', 'receiptId status')
    .populate('item', 'itemCode description unitOfMeasure itemType')
    .populate('storageLocation', 'locationCode name section')
    .populate('mainCategory', 'categoryCode name')
    .populate('subcategory', 'subcategoryCode name');
}

function formatId(sequence) {
  return `EQ-${String(sequence).padStart(8, '0')}`;
}

async function validateCategoryRelationship(mainCategoryId, subcategoryId, item) {
  const resolvedMainCategoryId = mainCategoryId || item.mainCategory?._id?.toString() || item.mainCategory?.toString();
  const resolvedSubcategoryId = subcategoryId || item.subcategory?._id?.toString() || item.subcategory?.toString();
  const [mainCategory, subcategory] = await Promise.all([
    resolvedMainCategoryId ? ItemCategory.findOne({ _id: resolvedMainCategoryId, isActive: true }).select('_id') : null,
    resolvedSubcategoryId ? ItemSubcategory.findOne({ _id: resolvedSubcategoryId, isActive: true }).select('mainCategory') : null,
  ]);
  if (resolvedMainCategoryId && !mainCategory) throw httpError('Select an active main category.', 400);
  if (resolvedSubcategoryId && !subcategory) throw httpError('Select an active subcategory.', 400);
  if (subcategory && (!mainCategory || subcategory.mainCategory.toString() !== mainCategory._id.toString())) {
    throw httpError('The selected subcategory does not belong to the selected main category.', 400);
  }
  if (item.mainCategory && mainCategory && item.mainCategory.toString() !== mainCategory._id.toString()) {
    throw httpError('The equipment category must match the selected item master category.', 400);
  }
  if (item.subcategory && subcategory && item.subcategory.toString() !== subcategory._id.toString()) {
    throw httpError('The equipment subcategory must match the selected item master subcategory.', 400);
  }
  return { mainCategory: mainCategory?._id, subcategory: subcategory?._id };
}

export async function getEquipmentOptions(actor) {
  const locationFilter = ['Administrative', 'Read-only/Auditor'].includes(actor.role)
    ? { isActive: true }
    : { isActive: true, section: actor.section };
  const locationIds = await StorageLocation.find(locationFilter).distinct('_id');
  const [receipts, purchaseOrders, items, itemCategories, itemSubcategories, storageLocations] = await Promise.all([
    Receipt.find({ status: 'Posted', 'items.storageLocation': { $in: locationIds } })
      .select('receiptId purchaseOrder items')
      .populate('purchaseOrder', 'poNumber itemDescription')
      .sort({ createdAt: -1 })
      .lean(),
    PurchaseOrder.find().select('poNumber itemDescription').sort({ poDate: -1 }).lean(),
    Item.find({ isActive: true, itemType: 'Asset' })
      .select('itemCode description mainCategory subcategory')
      .populate('mainCategory', 'categoryCode name')
      .populate('subcategory', 'subcategoryCode name mainCategory')
      .sort({ itemCode: 1 })
      .lean(),
    ItemCategory.find({ isActive: true }).select('categoryCode name').sort({ categoryCode: 1 }).lean(),
    ItemSubcategory.find({ isActive: true }).select('subcategoryCode name mainCategory').sort({ subcategoryCode: 1 }).lean(),
    StorageLocation.find(locationFilter).select('locationCode name').sort({ locationCode: 1 }).lean(),
  ]);
  return { receipts, purchaseOrders, items, itemCategories, itemSubcategories, storageLocations };
}

export async function listEquipment(search = '', actor) {
  if (typeof search !== 'string' || search.length > 200) {
    throw httpError('Search text must be 200 characters or fewer.', 400);
  }
  const query = {};
  if (!['Administrative', 'Read-only/Auditor'].includes(actor.role)) {
    query.storageLocation = {
      $in: await StorageLocation.find({ isActive: true, section: actor.section }).distinct('_id'),
    };
  }
  if (search.trim()) {
    const expression = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [
      { equipmentId: expression },
      { serialNumber: expression },
      { itemCode: expression },
      { make: expression },
      { model: expression },
      { partNumber: expression },
    ];
  }
  return equipmentQuery(Equipment.find(query).sort({ equipmentId: 1 })).lean();
}

export async function getEquipmentById(id, actor) {
  let query = Equipment.findById(id);
  if (actor && !['Administrative', 'Read-only/Auditor'].includes(actor.role)) {
    const locationIds = await StorageLocation.find({ isActive: true, section: actor.section }).distinct('_id');
    query = Equipment.findOne({ _id: id, storageLocation: { $in: locationIds } });
  }
  const equipment = await equipmentQuery(query).lean();
  if (!equipment) throw httpError('Equipment record not found.', 404);
  return equipment;
}

async function getPostedAssetReceipt(receiptId, itemId, storageLocationId) {
  const receipt = await Receipt.findOne({ _id: receiptId, status: 'Posted' }).select('purchaseOrder items');
  if (!receipt) throw httpError('Select a posted receipt.', 400);
  const line = receipt.items.find((entry) => (
    entry.item.toString() === itemId
    && entry.storageLocation.toString() === storageLocationId
    && entry.type === 'Asset'
  ));
  if (!line) throw httpError('The selected asset item and location are not on this receipt.', 400);
  const item = await Item.findOne({ _id: itemId, isActive: true });
  if (!item || item.itemType !== 'Asset') throw httpError('Select an active asset item.', 400);
  const location = await StorageLocation.findOne({ _id: storageLocationId, isActive: true }).select('_id section');
  if (!location) throw httpError('Select an active storage location.', 400);
  return { receipt, line, item, location };
}

function normalizeDetails(body, category) {
  return {
    storageLocation: body.storageLocationId,
    make: (body.make || '').trim(),
    serialNumber: (body.serialNumber || '').trim() || undefined,
    warrantyDate: body.warrantyDate || undefined,
    mainCategory: category.mainCategory,
    subcategory: category.subcategory,
    model: (body.model || '').trim(),
    partNumber: (body.partNumber || '').trim(),
    itemCondition: body.itemCondition || undefined,
    remarks: (body.remarks || '').trim(),
    count: Number(body.count),
  };
}

function rethrowDuplicateSerial(error) {
  if (error.code === 11000 && error.keyPattern?.serialNumber) {
    throw httpError('An equipment record with this serial number already exists.', 409);
  }
  throw error;
}

export async function createEquipment(body, actor) {
  const { receipt, line, item, location } = await getPostedAssetReceipt(
    body.receiptId,
    body.itemId,
    body.storageLocationId,
  );
  if (!['Administrative', 'Read-only/Auditor'].includes(actor.role) && location.section !== actor.section) {
    throw httpError('Equipment must be assigned to your section.', 403);
  }
  const existingCount = await Equipment.countDocuments({
    receipt: receipt._id,
    item: item._id,
    storageLocation: location._id,
  });
  if (existingCount >= line.quantity) {
    throw httpError('Equipment placeholders already exist for all units on this receipt line. Select one to complete its details.', 409);
  }
  const category = await validateCategoryRelationship(body.mainCategoryId, body.subcategoryId, item);
  const equipment = new Equipment({
    equipmentId: formatId(await reserveSequenceRange('equipment')),
    purchaseOrder: receipt.purchaseOrder,
    receipt: receipt._id,
    item: item._id,
    itemCode: item.itemCode,
    storageLocation: location._id,
    ...normalizeDetails(body, category),
    createdBy: actor._id,
    updatedBy: actor._id,
  });
  try {
    await equipment.save();
  } catch (error) {
    rethrowDuplicateSerial(error);
  }
  return getEquipmentById(equipment._id);
}

export async function updateEquipment(id, body, actor) {
  const equipment = await Equipment.findById(id);
  if (!equipment) throw httpError('Equipment record not found.', 404);
  if (!['Administrative', 'Read-only/Auditor'].includes(actor.role)) {
    const currentLocation = await StorageLocation.findById(equipment.storageLocation).select('section');
    if (!currentLocation || currentLocation.section !== actor.section) {
      throw httpError('Equipment record not found.', 404);
    }
  }
  const item = await Item.findOne({ _id: equipment.item, isActive: true });
  if (!item) throw httpError('The linked item is no longer active.', 409);
  const location = await StorageLocation.findOne({ _id: body.storageLocationId, isActive: true }).select('_id section');
  if (!location) throw httpError('Select an active storage location.', 400);
  if (!['Administrative', 'Read-only/Auditor'].includes(actor.role) && location.section !== actor.section) {
    throw httpError('Equipment must remain assigned to your section.', 403);
  }
  const category = await validateCategoryRelationship(body.mainCategoryId, body.subcategoryId, item);
  Object.assign(equipment, normalizeDetails(body, category), { updatedBy: actor._id });
  try {
    await equipment.save();
  } catch (error) {
    rethrowDuplicateSerial(error);
  }
  return getEquipmentById(equipment._id);
}
