import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import Area from '../models/Area.js';
import Equipment from '../models/Equipment.js';
import InventoryItem from '../models/InventoryItem.js';
import Item from '../models/Item.js';
import ItemCategory from '../models/ItemCategory.js';
import ItemIssueRequest from '../models/ItemIssueRequest.js';
import ItemSubcategory from '../models/ItemSubcategory.js';
import Receipt from '../models/Receipt.js';
import StorageLocation from '../models/StorageLocation.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import SystemMaster from '../models/SystemMaster.js';
import { normalizeMasterDisplay, normalizeMasterValue } from '../utils/normalizeMasterValue.js';

const COLLECTIONS = {
  'main-categories': { model: ItemCategory, search: ['categoryCode', 'description', 'name'] },
  subcategories: { model: ItemSubcategory, search: ['subcategoryCode', 'name', 'itemAdmin', 'functionId'] },
  items: { model: Item, search: ['itemCode', 'description', 'unitOfMeasure', 'itemType'] },
  areas: { model: Area, search: ['areaCode', 'description'] },
  systems: { model: SystemMaster, search: ['systemCode', 'name', 'description'] },
  locations: { model: StorageLocation, search: ['locationCode', 'name', 'areaCode', 'systemCode', 'system'] },
};
const SECTIONS = ['Process', 'Instrumentation', 'Control System'];

function httpError(message, status = 400) { return Object.assign(new Error(message), { status }); }
function requireText(value, label, max = 240) {
  if (typeof value !== 'string') throw httpError(`${label} is required.`);
  const result = normalizeMasterDisplay(value);
  if (!result) throw httpError(`${label} is required.`);
  if (result.length > max) throw httpError(`${label} cannot exceed ${max} characters.`);
  return result;
}
function optionalText(value, label, max = 120) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw httpError(`${label} must be text.`);
  if (value.trim().length > max) throw httpError(`${label} cannot exceed ${max} characters.`);
  return value.trim();
}
function collectionFor(type) {
  const collection = COLLECTIONS[type];
  if (!collection) throw httpError('Unknown generic master.', 404);
  return collection;
}
async function listFields(request) {
  const { model, search } = collectionFor(request.params.type);
  const term = String(request.query.search || request.query.code || '').trim();
  if (term.length > 120) throw httpError('Search text cannot exceed 120 characters.');
  const query = term ? { $or: search.map((field) => ({ [field]: new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') })) } : {};
  let cursor = model.find(query).sort(request.params.type === 'systems' ? { name: 1 } : { createdAt: -1 }).select('-__v');
  if (request.params.type === 'subcategories') cursor = cursor.populate('mainCategory', 'categoryCode name description');
  if (request.params.type === 'items') cursor = cursor.populate('mainCategory', 'categoryCode name').populate('subcategory', 'subcategoryCode name');
  if (request.params.type === 'locations') cursor = cursor.select('-attachment.data -itemImage.data');
  const records = await cursor.lean();
  if (request.params.type === 'locations') return records.map((record) => ({ ...record, attachment: record.attachment ? { documentId: record.attachment.documentId, documentName: record.attachment.documentName || record.attachment.filename, filename: record.attachment.filename, mimeType: record.attachment.mimeType, size: record.attachment.size } : null, itemImage: record.itemImage ? { filename: record.itemImage.filename, mimeType: record.itemImage.mimeType, size: record.itemImage.size } : null }));
  if (request.params.type === 'items' && records.length) {
    const stocks = await InventoryItem.aggregate([
      { $match: { masterItem: { $in: records.map(({ _id }) => _id) }, classification: 'spare_consumable', approvalStatus: 'approved' } },
      { $group: { _id: '$masterItem', availableStock: { $sum: '$availableQuantity' }, reservedStock: { $sum: '$reservedQuantity' } } },
    ]);
    const byId = new Map(stocks.map((stock) => [String(stock._id), stock]));
    return records.map((record) => ({ ...record, availableStock: byId.get(String(record._id))?.availableStock || 0, reservedStock: byId.get(String(record._id))?.reservedStock || 0 }));
  }
  return records;
}

export async function listGenericMaster(request, response) {
  const records = await listFields(request);
  return response.json({ success: true, data: { records } });
}

async function genericBody(type, body, actor, current = {}) {
  const userId = optionalText(body.userId, 'User ID', 80) ?? current.userId ?? actor.userId ?? '';
  const stageId = optionalText(body.stageId, 'Stage ID', 80) ?? current.stageId ?? '';
  const regStatus = optionalText(body.regStatus, 'Registration status', 80) ?? current.regStatus ?? '';
  const regTime = body.regTime === undefined || body.regTime === '' ? current.regTime || new Date() : new Date(body.regTime);
  if (Number.isNaN(new Date(regTime).getTime())) throw httpError('Registration time must be a valid date.');
  const common = { userId, stageId, regStatus, regTime };
  if (type === 'main-categories') {
    const categoryCode = requireText(body.categoryCode ?? current.categoryCode, 'Item main category code', 40).toUpperCase();
    const description = requireText(body.description ?? body.name ?? current.description ?? current.name, 'Description');
    return { ...common, categoryCode, name: description, description };
  }
  if (type === 'subcategories') {
    const subcategoryCode = requireText(body.subcategoryCode ?? current.subcategoryCode, 'Item subcategory code', 40).toUpperCase();
    const mainCategory = body.mainCategory ?? current.mainCategory?._id ?? current.mainCategory;
    if (!mongoose.isValidObjectId(mainCategory)) throw httpError('Select a valid main category.');
    return { ...common, subcategoryCode, mainCategory, name: requireText(body.description ?? body.name ?? current.name, 'Subcategory description'), itemAdmin: optionalText(body.itemAdmin, 'Item admin', 80) ?? current.itemAdmin ?? '', functionId: optionalText(body.functionId, 'Function ID', 80) ?? current.functionId ?? '' };
  }
  if (type === 'items') {
    const itemCode = requireText(body.itemCode ?? current.itemCode, 'Item code', 60).toUpperCase();
    const itemType = body.itemType ?? current.itemType;
    if (!['Asset', 'Consumable'].includes(itemType)) throw httpError('Select a valid item type.');
    const thresholdLevel = Number(body.thresholdLevel ?? current.thresholdLevel ?? 0);
    if (!Number.isFinite(thresholdLevel) || thresholdLevel < 0) throw httpError('Threshold level must be zero or greater.');
    const mainCategoryId = body.mainCategory !== undefined ? body.mainCategory || undefined : current.mainCategory?._id || current.mainCategory;
    const subcategoryId = body.subcategory !== undefined ? body.subcategory || undefined : current.subcategory?._id || current.subcategory;
    const mainCategory = mainCategoryId ? await ItemCategory.findById(mainCategoryId).select('_id') : null;
    const subcategory = subcategoryId ? await ItemSubcategory.findById(subcategoryId).select('_id mainCategory') : null;
    if (mainCategoryId && !mainCategory) throw httpError('Select a valid main category.');
    if (subcategoryId && !subcategory) throw httpError('Select a valid item subcategory.');
    if (subcategory && (!mainCategory || String(subcategory.mainCategory) !== String(mainCategory._id))) throw httpError('The selected subcategory must belong to the selected main category.');
    return { ...common, itemCode, description: requireText(body.description ?? current.description, 'Description'), unitOfMeasure: requireText(body.unitOfMeasure ?? current.unitOfMeasure, 'Unit of measure', 40), itemType, thresholdLevel, mainCategory: mainCategory?._id, subcategory: subcategory?._id, itemAdmin: optionalText(body.itemAdmin, 'Item admin', 80) ?? current.itemAdmin ?? '', functionId: optionalText(body.functionId, 'Function ID', 80) ?? current.functionId ?? '' };
  }
  if (type === 'areas') {
    return { ...common, areaCode: requireText(body.areaCode ?? current.areaCode, 'Area code', 40).toUpperCase(), description: requireText(body.description ?? current.description, 'Area description') };
  }
  if (type === 'systems') {
    const name = requireText(body.description ?? body.name ?? current.description ?? current.name, 'System / facility description');
    return { ...common, systemCode: requireText(body.systemCode ?? current.systemCode, 'System / facility code', 40).toUpperCase(), systemCategory: optionalText(body.systemCategory, 'System / facility category', 120) ?? current.systemCategory ?? '', name, description: name };
  }
  const locationCode = requireText(body.locationCode ?? current.locationCode, 'Location / tag code', 40).toUpperCase();
  const name = requireText(body.description ?? body.name ?? current.name, 'Location description');
  const section = body.section ?? current.section ?? 'Control System';
  if (!SECTIONS.includes(section)) throw httpError('Select a valid inventory section.');
  const systemCode = requireText(body.systemCode ?? current.systemCode, 'System code', 40).toUpperCase();
  const system = await SystemMaster.findOne({ systemCode }).select('name');
  if (!system) throw httpError('Select a configured System code.');
  const areaCode = requireText(body.areaCode ?? current.areaCode, 'Area code', 40).toUpperCase();
  if (!await Area.exists({ areaCode })) throw httpError('Select a configured Area code.');
  return { ...common, locationCode, name, section, system: system.name, systemCode, areaCode, remarks: optionalText(body.remarks, 'Remarks', 2000) ?? current.remarks ?? '' };
}

export async function createGenericMaster(request, response) {
  const { model } = collectionFor(request.params.type);
  const values = await genericBody(request.params.type, request.body, request.user);
  if (request.params.type === 'systems') {
    values.normalizedName = normalizeMasterValue(values.name);
    values.createdBy = request.user._id;
    values.updatedBy = request.user._id;
  }
  if (request.params.type === 'subcategories') {
    values.normalizedName = normalizeMasterValue(values.name);
    values.createdBy = request.user._id;
    values.updatedBy = request.user._id;
  }
  if (request.params.type === 'systems' || request.params.type === 'subcategories') {
    values.approvalStatus = 'pending';
    values.isActive = true;
  }
  try {
    const [record] = await model.create([{ ...values, ...(request.params.type === 'locations' ? { attachment: request.files?.attachment?.[0] ? storedFile(request.files.attachment[0]) : undefined, itemImage: request.files?.itemImage?.[0] ? storedFile(request.files.itemImage[0]) : undefined } : {}) }]);
    return response.status(201).json({ success: true, data: { record: publicRecord(request.params.type, record) } });
  } catch (error) { return duplicateError(error, request.params.type); }
}

function storedFile(file) { return { documentId: randomUUID(), documentName: file.originalname, filename: file.originalname, mimeType: file.mimetype, size: file.size, data: file.buffer }; }
function publicRecord(type, record) {
  const value = record.toObject ? record.toObject() : { ...record };
  if (type === 'locations') {
    if (value.attachment) value.attachment = { documentId: value.attachment.documentId, documentName: value.attachment.documentName || value.attachment.filename, filename: value.attachment.filename, mimeType: value.attachment.mimeType, size: value.attachment.size };
    if (value.itemImage) value.itemImage = { filename: value.itemImage.filename, mimeType: value.itemImage.mimeType, size: value.itemImage.size };
  }
  return value;
}
function duplicateError(error, type) {
  if (error.code === 11000) throw httpError(`A ${type.replaceAll('-', ' ')} record with that code already exists.`, 409);
  throw error;
}

export async function updateGenericMaster(request, response) {
  const { model } = collectionFor(request.params.type);
  if (!mongoose.isValidObjectId(request.params.id)) throw httpError('Select a valid Generic record.', 400);
  const record = await model.findById(request.params.id);
  if (!record) throw httpError('Generic record not found.', 404);
  const previousName = record.name;
  const previousCode = request.params.type === 'areas' ? record.areaCode : request.params.type === 'systems' ? record.systemCode : undefined;
  const values = await genericBody(request.params.type, request.body, request.user, record.toObject());
  if (request.params.type === 'areas' && values.areaCode !== previousCode && await StorageLocation.exists({ areaCode: previousCode })) {
    throw httpError('This Area code is used by Location / Tag records. Update those records before changing the code.', 409);
  }
  if (request.params.type === 'systems' && previousCode && values.systemCode !== previousCode && await StorageLocation.exists({ systemCode: previousCode })) {
    throw httpError('This System code is used by Location / Tag records. Update those records before changing the code.', 409);
  }
  Object.assign(record, values);
  if (request.params.type === 'systems' || request.params.type === 'subcategories') {
    if (values.name !== previousName) { record.approvalStatus = 'pending'; record.approvedBy = undefined; record.approvedAt = undefined; }
    record.normalizedName = normalizeMasterValue(values.name);
    record.updatedBy = request.user._id;
  }
  if (request.params.type === 'locations') {
    if (request.body.removeAttachment === 'true') record.attachment = undefined;
    if (request.body.removeItemImage === 'true') record.itemImage = undefined;
    if (request.files?.attachment?.[0]) record.attachment = storedFile(request.files.attachment[0]);
    if (request.files?.itemImage?.[0]) record.itemImage = storedFile(request.files.itemImage[0]);
  }
  try { await record.save(); return response.json({ success: true, data: { record: publicRecord(request.params.type, record) } }); }
  catch (error) { return duplicateError(error, request.params.type); }
}

export async function deleteGenericMaster(request, response) {
  const { model } = collectionFor(request.params.type);
  const { type, id } = { type: request.params.type, id: request.params.id };
  if (!mongoose.isValidObjectId(id)) throw httpError('Select a valid Generic record.', 400);
  const record = await model.findById(id);
  if (!record) throw httpError('Generic record not found.', 404);
  let inUse = false;
  if (type === 'main-categories') inUse = await Item.exists({ mainCategory: id }) || await ItemSubcategory.exists({ mainCategory: id }) || await Equipment.exists({ mainCategory: id });
  if (type === 'subcategories') inUse = await Item.exists({ subcategory: id }) || await Equipment.exists({ subcategory: id });
  if (type === 'items') inUse = await InventoryItem.exists({ masterItem: id }) || await Equipment.exists({ item: id }) || await ItemIssueRequest.exists({ 'items.item': id }) || await Receipt.exists({ 'items.item': id });
  if (type === 'areas') inUse = await StorageLocation.exists({ areaCode: record.areaCode });
  if (type === 'systems') inUse = await SubsystemMaster.exists({ system: id }) || await StorageLocation.exists(record.systemCode ? { $or: [{ systemCode: record.systemCode }, { system: record.name }] } : { system: record.name }) || await InventoryItem.exists({ system: record.name });
  if (type === 'locations') inUse = await Equipment.exists({ storageLocation: id }) || await InventoryItem.exists({ storageLocation: id }) || await Receipt.exists({ 'items.storageLocation': id });
  if (inUse) throw httpError('This record is referenced by operational records and cannot be deleted.', 409);
  await model.deleteOne({ _id: id });
  return response.json({ success: true, data: { deletedId: id } });
}

export async function genericDatabaseInfo(request, response) {
  return response.json({ success: true, data: { host: mongoose.connection.host || '', database: mongoose.connection.name || '' } });
}

export async function genericLocationFile(request, response) {
  if (!['attachment', 'itemImage'].includes(request.params.kind)) throw httpError('Unknown file type.', 404);
  if (!mongoose.isValidObjectId(request.params.id)) throw httpError('Select a valid Location / Tag record.', 400);
  const record = await StorageLocation.findById(request.params.id).select(`+${request.params.kind}.data ${request.params.kind}.filename ${request.params.kind}.mimeType`);
  const file = record?.[request.params.kind];
  if (!file?.data) throw httpError('File not found.', 404);
  response.set({ 'Content-Type': file.mimeType || 'application/octet-stream', 'Content-Disposition': `inline; filename="${String(file.filename || 'file').replace(/["\r\n]/g, '')}"`, 'X-Content-Type-Options': 'nosniff' });
  return response.send(file.data);
}
