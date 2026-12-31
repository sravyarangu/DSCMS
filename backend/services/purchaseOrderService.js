import Currency from '../models/Currency.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import Receipt from '../models/Receipt.js';
import User from '../models/User.js';
import Vendor from '../models/Vendor.js';
import { assertRecordOwnerOrAdministrator } from '../utils/recordAuthorization.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function orderQuery(query) {
  return query
    .select('-attachment.data')
    .populate('vendor', 'vendorCode vendorName')
    .populate('currency', 'countryName code name symbol isActive approvalStatus')
    .populate('indenter', 'name userId')
    .populate('createdBy', 'name userId')
    .populate('updatedBy', 'name userId');
}

function normalizeOrder(body) {
  const isLocal = body.procurementMode === 'Local';
  return {
    poNumber: body.poNumber.trim(),
    itemDescription: body.itemDescription.trim(),
    vendor: body.vendorId,
    currency: body.currencyId,
    indenter: body.indenterId,
    status: body.status,
    poDate: body.poDate,
    procurementMode: body.procurementMode,
    poAmountTot: isLocal ? Number(body.poAmountTot) : undefined,
    poAmountFe: isLocal ? undefined : Number(body.poAmountFe),
    deliveryDate: body.deliveryDate,
  };
}

async function validateReferences(order, { allowExistingCurrency = false, allowExistingVendor = false } = {}) {
  const [vendor, currency, indenter] = await Promise.all([
    Vendor.findOne(allowExistingVendor
      ? { _id: order.vendor }
      : { _id: order.vendor, isActive: true, approvalStatus: 'approved' }).select('_id'),
    Currency.findOne(allowExistingCurrency
      ? { _id: order.currency }
      : { _id: order.currency, isActive: true, approvalStatus: 'approved' }).select('_id'),
    User.findOne({ _id: order.indenter, isActive: true }).select('_id'),
  ]);
  if (!vendor) throw httpError('Select an active, approved vendor from the configured vendor records.', 400);
  if (!currency) throw httpError('Select an active, approved currency from the configured country-currency records.', 400);
  if (!indenter) throw httpError('Select an active indenter from the configured user records.', 400);
}

function rethrowDuplicateOrderNumber(error) {
  if (error.code === 11000 && error.keyPattern?.poNumber) {
    throw httpError('A purchase order with this PO Number already exists.', 409);
  }
  throw error;
}

export async function getPurchaseOrderOptions() {
  const [vendors, currencies, indenters] = await Promise.all([
    Vendor.find({ isActive: true, approvalStatus: 'approved' }).select('vendorCode vendorName').sort({ vendorCode: 1 }).lean(),
    Currency.find({ isActive: true, approvalStatus: 'approved' })
      .select('countryName code name symbol')
      .sort({ countryName: 1, code: 1 })
      .lean(),
    User.find({ isActive: true }).select('userId name').sort({ name: 1 }).lean(),
  ]);
  return {
    vendors: vendors.map(({ _id, vendorCode, vendorName }) => ({ id: _id.toString(), vendorCode, vendorName })),
    currencies: currencies.map(({ _id, countryName, code, name, symbol }) => ({
      id: _id.toString(),
      countryName,
      code,
      name,
      symbol,
    })),
    indenters: indenters.map(({ _id, userId, name }) => ({ id: _id.toString(), userId, name })),
  };
}

export async function listPurchaseOrders(search = '') {
  if (typeof search !== 'string' || search.length > 200) {
    throw httpError('Search text must be 200 characters or fewer.', 400);
  }
  const query = {};
  if (search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const expression = new RegExp(escapedSearch, 'i');
    query.$or = [{ poNumber: expression }, { itemDescription: expression }];
  }
  return orderQuery(PurchaseOrder.find(query).sort({ poDate: -1, poNumber: 1 })).lean();
}

export async function getPurchaseOrderById(id) {
  const purchaseOrder = await orderQuery(PurchaseOrder.findById(id)).lean();
  if (!purchaseOrder) throw httpError('Purchase order not found.', 404);
  return purchaseOrder;
}

export async function createPurchaseOrder(body, userId, uploadedFile) {
  const order = normalizeOrder(body);
  await validateReferences(order);
  const purchaseOrder = new PurchaseOrder({
    ...order,
    ...(uploadedFile ? { attachment: uploadedFile } : {}),
    createdBy: userId,
    updatedBy: userId,
  });
  try {
    await purchaseOrder.save();
  } catch (error) {
    rethrowDuplicateOrderNumber(error);
  }
  return getPurchaseOrderById(purchaseOrder._id);
}

export async function updatePurchaseOrder(id, body, userId, role, uploadedFile) {
  const purchaseOrder = await PurchaseOrder.findById(id);
  if (!purchaseOrder) throw httpError('Purchase order not found.', 404);
  assertRecordOwnerOrAdministrator(purchaseOrder, userId, role, 'purchase order');

  const order = normalizeOrder(body);
  const currencyUnchanged = String(purchaseOrder.currency) === String(order.currency);
  const vendorUnchanged = String(purchaseOrder.vendor) === String(order.vendor);
  await validateReferences(order, { allowExistingCurrency: currencyUnchanged, allowExistingVendor: vendorUnchanged });
  Object.assign(purchaseOrder, order, { updatedBy: userId });
  if (uploadedFile) purchaseOrder.attachment = uploadedFile;
  try {
    await purchaseOrder.save();
  } catch (error) {
    rethrowDuplicateOrderNumber(error);
  }
  return getPurchaseOrderById(purchaseOrder._id);
}

export async function deletePurchaseOrder(id) {
  if (await Receipt.exists({ purchaseOrder: id })) {
    throw httpError('Purchase orders linked to receipts cannot be deleted.', 409);
  }
  const purchaseOrder = await PurchaseOrder.findByIdAndDelete(id).select('_id');
  if (!purchaseOrder) throw httpError('Purchase order not found.', 404);
}

export async function getPurchaseOrderAttachment(id) {
  const purchaseOrder = await PurchaseOrder.findById(id).select('attachment.filename attachment.mimeType attachment.data').lean();
  if (!purchaseOrder) throw httpError('Purchase order not found.', 404);
  if (!purchaseOrder.attachment) throw httpError('This purchase order has no attachment.', 404);
  return purchaseOrder.attachment;
}
