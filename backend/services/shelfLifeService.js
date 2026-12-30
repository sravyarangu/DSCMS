import PurchaseOrder from '../models/PurchaseOrder.js';
import Receipt from '../models/Receipt.js';
import { normalizeMasterValue } from '../utils/normalizeMasterValue.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DURATION_PATTERN = /^\s*(\d+)\s*(years?|yrs?|y|months?|mos?|mo|m|weeks?|wks?|wk|w|days?|d)\s*$/i;

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseShelfLifeDuration(value) {
  const match = String(value || '').match(DURATION_PATTERN);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isSafeInteger(amount) || amount < 1) return null;
  const unit = match[2].toLowerCase();
  const multiplier = /^(m|mo|mos|month|months)$/.test(unit) ? 'months'
    : /^(w|wk|wks|week|weeks)$/.test(unit) ? 'weeks'
      : /^(d|day|days)$/.test(unit) ? 'days' : 'years';
  return { amount, unit: multiplier };
}

export function getShelfLifeEndDate(record) {
  const duration = parseShelfLifeDuration(record.serviceShelfLife);
  const purchaseDate = record.purchaseDate ? new Date(record.purchaseDate) : null;
  if (!duration || !purchaseDate || Number.isNaN(purchaseDate.getTime())) return null;
  const endDate = new Date(Date.UTC(purchaseDate.getUTCFullYear(), purchaseDate.getUTCMonth(), 1));
  if (duration.unit === 'years') endDate.setUTCFullYear(endDate.getUTCFullYear() + duration.amount);
  else if (duration.unit === 'months') endDate.setUTCMonth(endDate.getUTCMonth() + duration.amount);
  if (duration.unit === 'years' || duration.unit === 'months') {
    const lastDayOfMonth = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth() + 1, 0)).getUTCDate();
    endDate.setUTCDate(Math.min(purchaseDate.getUTCDate(), lastDayOfMonth));
  } else {
    endDate.setUTCDate(purchaseDate.getUTCDate());
    endDate.setUTCDate(endDate.getUTCDate() + (duration.unit === 'weeks' ? duration.amount * 7 : duration.amount));
  }
  return Number.isNaN(endDate.getTime()) ? null : endDate;
}

export async function getPostedReceiptDatesByPoReference(records) {
  const references = [...new Set(records.map(({ poRef }) => String(poRef || '').trim()).filter(Boolean))];
  if (!references.length) return new Map();

  const patterns = references.map((reference) => new RegExp(
    `^${reference.split(/\s+/).map(escapeRegExp).join('\\s+')}$`,
    'i',
  ));
  const purchaseOrders = await PurchaseOrder.find({ poNumber: { $in: patterns } })
    .select('_id poNumber')
    .lean();
  if (!purchaseOrders.length) return new Map();

  const receipts = await Receipt.find({
    purchaseOrder: { $in: purchaseOrders.map(({ _id }) => _id) },
    status: 'Posted',
  })
    .select('purchaseOrder receiptDate')
    .sort({ receiptDate: 1, _id: 1 })
    .lean();
  const dateByOrderId = new Map();
  for (const receipt of receipts) {
    const orderId = receipt.purchaseOrder.toString();
    if (!dateByOrderId.has(orderId)) dateByOrderId.set(orderId, receipt.receiptDate);
  }
  return new Map(purchaseOrders
    .filter(({ _id }) => dateByOrderId.has(_id.toString()))
    .map(({ _id, poNumber }) => [normalizeMasterValue(poNumber), dateByOrderId.get(_id.toString())]));
}

export function daysUntilExpiry(endDate, now) {
  return Math.ceil((Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate())
    - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / DAY_MS);
}
