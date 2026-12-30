import Equipment from '../models/Equipment.js';
import AuditLog from '../models/AuditLog.js';
import InventoryItem from '../models/InventoryItem.js';
import Item from '../models/Item.js';
import ItemIssueRequest from '../models/ItemIssueRequest.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import StockTransaction from '../models/StockTransaction.js';
import Vendor from '../models/Vendor.js';
import { ROLES } from '../config/roles.js';
import { getSectionRecordFilter } from '../utils/recordAuthorization.js';

const REPORTS = Object.freeze({
  'audit-trail': {
    headers: ['Date', 'User ID', 'User', 'Role', 'Action', 'Module', 'Record ID', 'Status', 'Remarks'],
    async rows() {
      const records = await AuditLog.find()
        .sort({ createdAt: -1 })
        .limit(500)
        .lean();
      return records.map((record) => [
        record.createdAt, record.userIdentifier, record.userName, record.role,
        record.action, record.module, record.recordId, record.status, record.remarks,
      ]);
    },
  },
  items: {
    headers: ['Item Code', 'Description', 'Type', 'Unit', 'Threshold', 'Active'],
    async rows() {
      const items = await Item.find().sort({ itemCode: 1 }).lean();
      return items.map((item) => [
        item.itemCode, item.description, item.itemType, item.unitOfMeasure, item.thresholdLevel, item.isActive,
      ]);
    },
  },
  'location-tags': {
    headers: ['System', 'Subsystem', 'Item', 'Tag', 'Serial', 'Location', 'Custodian ID', 'Custodian Name', 'Health'],
    async rows(actor) {
      const query = { section: 'Control System', importId: { $exists: true } };
      if ([ROLES.ENGINEER, ROLES.APPROVER].includes(actor.role)) {
        query.system = { $in: actor.assignedSystems || [] };
        if (!actor.assignedSystems?.length) query._id = { $exists: false };
      }
      const records = await InventoryItem.find(query).sort({ system: 1, subsystem: 1, itemName: 1 }).lean();
      return records.map((record) => [
        record.system, record.subsystem, record.itemName, record.tagNumber, record.serialNumber, record.location,
        record.custodianUserId, record.custodianName, record.healthConditionStatus,
      ]);
    },
  },
  'equipment-stock-details': {
    headers: ['Equipment ID', 'Item Code', 'Description', 'Location', 'Serial', 'Status', 'Warranty Date'],
    async rows() {
      const equipment = await Equipment.find()
        .populate('item', 'description')
        .populate('storageLocation', 'name locationCode')
        .sort({ equipmentId: 1 })
        .lean();
      return equipment.map((record) => [
        record.equipmentId, record.itemCode, record.item?.description, record.storageLocation?.name,
        record.serialNumber, record.status, record.warrantyDate,
      ]);
    },
  },
  vendor: {
    headers: ['Vendor Code', 'Vendor Name', 'Active'],
    async rows() {
      const vendors = await Vendor.find().sort({ vendorCode: 1 }).lean();
      return vendors.map((vendor) => [vendor.vendorCode, vendor.vendorName, vendor.isActive]);
    },
  },
  'purchase-order': {
    headers: ['PO Number', 'PO Date', 'Description', 'Vendor', 'Currency', 'Procurement Mode', 'Local Amount', 'FE Amount', 'Delivery Date', 'Status'],
    async rows() {
      const records = await PurchaseOrder.find()
        .populate('vendor', 'vendorCode vendorName')
        .populate('currency', 'code name')
        .sort({ poDate: -1 })
        .lean();
      return records.map((record) => [
        record.poNumber, record.poDate, record.itemDescription,
        record.vendor?.vendorName || record.vendor?.vendorCode,
        record.currency?.code || record.currency?.name,
        record.procurementMode, record.poAmountTot, record.poAmountFe, record.deliveryDate, record.status,
      ]);
    },
  },
  'item-requests': {
    headers: ['Request ID', 'Date', 'Requester ID', 'Requester', 'System', 'Subsystem', 'Custodian ID', 'Custodian', 'Purpose', 'Items', 'Status'],
    async rows(actor) {
      const sectionFilter = await getSectionRecordFilter(actor);
      const query = sectionFilter.createdBy
        ? {
          $or: [
            { createdBy: sectionFilter.createdBy },
            ...(actor.role === ROLES.ENGINEER ? [{ approvedBy: actor._id }] : []),
          ],
        }
        : {};
      const records = await ItemIssueRequest.find(query)
        .populate('requestedBy', 'userId name')
        .populate('approvedBy', 'userId name')
        .sort({ createdAt: -1 })
        .lean();
      return records.map((record) => [
        record.requestId, record.requestDate, record.requestedBy?.userId, record.requestedBy?.name,
        record.system, record.subsystem, record.approvedBy?.userId, record.approvedBy?.name,
        record.purpose, record.items.map(({ itemCode, quantity }) => `${itemCode} (${quantity})`).join('; '),
        record.status,
      ]);
    },
  },
  'items-issued': {
    headers: ['Date', 'Item', 'Quantity', 'Section', 'System', 'Transaction', 'Performed By'],
    async rows() {
      const records = await StockTransaction.find({ transactionType: 'issue', status: 'completed' })
        .populate('performedBy', 'userId name')
        .sort({ createdAt: -1 })
        .lean();
      return records.map((record) => [
        record.createdAt, record.itemName, record.quantity, record.section, record.system,
        record.transactionType, record.performedBy?.userId || record.performedBy?.name,
      ]);
    },
  },
  'equipment-stock-summary': {
    headers: ['Item Code', 'Status', 'Equipment Count'],
    async rows() {
      const records = await Equipment.aggregate([
        { $group: { _id: { itemCode: '$itemCode', status: '$status' }, equipmentCount: { $sum: '$count' } } },
        { $sort: { '_id.itemCode': 1, '_id.status': 1 } },
      ]);
      return records.map(({ _id, equipmentCount }) => [_id.itemCode, _id.status, equipmentCount]);
    },
  },
  'consumable-stock-summary': {
    headers: ['Item Code', 'Description', 'Available Stock', 'Reserved Stock', 'Net Stock'],
    async rows() {
      const records = await InventoryItem.aggregate([
        { $match: { masterItem: { $exists: true }, classification: 'spare_consumable', approvalStatus: 'approved' } },
        {
          $group: {
            _id: '$masterItem',
            available: { $sum: '$availableQuantity' },
            reserved: { $sum: '$reservedQuantity' },
          },
        },
      ]);
      const items = await Item.find({ _id: { $in: records.map(({ _id }) => _id) } })
        .select('itemCode description')
        .lean();
      const itemById = new Map(items.map((item) => [item._id.toString(), item]));
      return records.map((record) => {
        const item = itemById.get(record._id.toString());
        return [
          item?.itemCode, item?.description, record.available, record.reserved,
          Math.max(0, record.available - record.reserved),
        ];
      });
    },
  },
});

function csvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' && /^[\t\r=+\-@]/.test(value)) value = `'${value}`;
  const text = value instanceof Date ? value.toISOString() : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function serializeReportCsv(headers, rows) {
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export async function generateReport(reportId, actor) {
  const report = REPORTS[reportId];
  if (!report) {
    const error = new Error('Select a supported report.');
    error.status = 404;
    throw error;
  }
  return {
    filename: `${reportId}-${new Date().toISOString().slice(0, 10)}.csv`,
    content: serializeReportCsv(report.headers, await report.rows(actor)),
  };
}
