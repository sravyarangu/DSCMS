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
    dateIndex: 0,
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
    headers: ['Source', 'Item Code', 'Description', 'Type', 'Unit', 'Main Category', 'Subcategory', 'System', 'Subsystem', 'Location', 'Threshold', 'Stage', 'Approved By (ID : Name)', 'Custodian', 'Active', 'Created At'],
    dateIndex: 15,
    async rows(actor) {
      const items = await Item.find().populate('mainCategory', 'name').populate('subcategory', 'name').sort({ itemCode: 1 }).lean();
      const query = {};
      if ([ROLES.ENGINEER, ROLES.APPROVER].includes(actor.role)) {
        query.system = { $in: actor.assignedSystems || [] };
        if (!actor.assignedSystems?.length) query._id = { $exists: false };
      }
      const inventory = await InventoryItem.find(query).sort({ system: 1, subsystem: 1, itemName: 1 }).lean();
      const masterRows = items.map((item) => [
        'Item Master', item.itemCode, item.description, item.itemType, item.unitOfMeasure, item.mainCategory?.name, item.subcategory?.name,
        '', '', '', item.thresholdLevel, item.regStatus || item.stageId || (item.isActive ? 'Active' : 'Inactive'), '', '', item.isActive, item.createdAt,
      ]);
      const inventoryRows = inventory.map((record) => [
        record.importId ? 'Imported Inventory' : 'Stock Inventory', record.srNo || record.tagNumber || record.itemName,
        record.description || record.itemName, record.classification || record.serviceClassification, '', '', '', record.system,
        record.subsystem, record.location, record.minimumSpareQty ?? record.minimumStock ?? '',
        record.approvalStatus === 'approved' ? 'Verified' : 'Not verified', '',
        record.custodianUserId && record.custodianName ? `${record.custodianUserId} : ${record.custodianName}` : record.custodianUserId || record.custodianName || record.custodian,
        record.approvalStatus !== 'rejected', record.updatedAt || record.createdAt,
      ]);
      return [...masterRows, ...inventoryRows];
    },
  },
  'location-tags': {
    headers: ['System', 'Subsystem', 'Item', 'Tag', 'Serial', 'Location', 'Custodian ID', 'Custodian Name', 'Stage', 'Approved By (ID : Name)', 'Health', 'Updated At'],
    dateIndex: 11,
    locationIndex: 5,
    async rows(actor) {
      const query = { section: 'Control System', importId: { $exists: true } };
      if ([ROLES.ENGINEER, ROLES.APPROVER].includes(actor.role)) {
        query.system = { $in: actor.assignedSystems || [] };
        if (!actor.assignedSystems?.length) query._id = { $exists: false };
      }
      const records = await InventoryItem.find(query).sort({ system: 1, subsystem: 1, itemName: 1 }).lean();
      return records.map((record) => [
        record.system, record.subsystem, record.itemName, record.tagNumber, record.serialNumber, record.location,
        record.custodianUserId, record.custodianName, record.approvalStatus === 'approved' ? 'Verified' : 'Not verified', '', record.healthConditionStatus,
        record.updatedAt || record.createdAt,
      ]);
    },
  },
  'equipment-stock-details': {
    headers: ['Source', 'Equipment ID', 'Item Code', 'Description', 'Location', 'Serial', 'Status', 'Stage', 'Approved By (ID : Name)', 'Custodian', 'Warranty Date', 'Recorded At'],
    dateIndex: 11,
    locationIndex: 4,
    async rows(actor) {
      const equipment = await Equipment.find()
        .populate('item', 'description')
        .populate('storageLocation', 'name locationCode')
        .populate({ path: 'receipt', populate: { path: 'approvedBy', select: 'userId name' } })
        .sort({ equipmentId: 1 })
        .lean();
      const imported = await InventoryItem.find({ section: 'Control System', importId: { $exists: true } })
        .sort({ system: 1, subsystem: 1, itemName: 1 }).lean();
      const equipmentRows = equipment.map((record) => [
        'Equipment', record.equipmentId, record.itemCode, record.item?.description, record.storageLocation?.name,
        record.serialNumber, record.status, record.receipt?.status === 'Posted' ? 'Verified' : 'Not verified',
        record.receipt?.approvedBy ? `${record.receipt.approvedBy.userId} : ${record.receipt.approvedBy.name}` : '',
        '', record.warrantyDate, record.createdAt,
      ]);
      const assigned = [ROLES.ENGINEER, ROLES.APPROVER].includes(actor.role)
        ? new Set((actor.assignedSystems || []).map((value) => String(value).toLowerCase())) : null;
      const inventoryRows = imported.filter((record) => !assigned || assigned.has(String(record.system).toLowerCase())).map((record) => [
        'Control Systems Inventory', record.tagNumber || record.sNo, record.srNo || record.itemName, record.description || record.itemName,
        record.location, record.serialNumber || record.srNo, record.healthConditionStatus || '—',
        record.approvalStatus === 'approved' ? 'Verified' : 'Not verified', '',
        record.custodianUserId && record.custodianName ? `${record.custodianUserId} : ${record.custodianName}` : record.custodianUserId || record.custodianName || record.custodian,
        '', record.updatedAt || record.createdAt,
      ]);
      return [...equipmentRows, ...inventoryRows];
    },
  },
  vendor: {
    headers: ['Vendor Code', 'Vendor Name', 'Active', 'Approval Status', 'Created At'],
    dateIndex: 4,
    async rows() {
      const vendors = await Vendor.find().sort({ vendorCode: 1 }).lean();
      return vendors.map((vendor) => [vendor.vendorCode, vendor.vendorName, vendor.isActive, vendor.approvalStatus || 'Pending review', vendor.createdAt]);
    },
  },
  'purchase-order': {
    headers: ['PO Number', 'PO Date', 'Description', 'Vendor', 'Currency', 'Procurement Mode', 'Local Amount', 'FE Amount', 'Delivery Date', 'Status'],
    dateIndex: 1,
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
    dateIndex: 1,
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
    dateIndex: 0,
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
    headers: ['Source', 'Item Code', 'Status', 'Equipment Count', 'Stage', 'Approved By (ID : Name)', 'Custodian'],
    async rows(actor) {
      const records = await Equipment.aggregate([
        { $group: { _id: { itemCode: '$itemCode', status: '$status' }, equipmentCount: { $sum: '$count' } } },
        { $sort: { '_id.itemCode': 1, '_id.status': 1 } },
      ]);
      const equipmentRows = records.map(({ _id, equipmentCount }) => ['Equipment', _id.itemCode, _id.status, equipmentCount, 'Verified', '', '']);
      const importedQuery = { section: 'Control System', importId: { $exists: true } };
      if ([ROLES.ENGINEER, ROLES.APPROVER].includes(actor.role)) importedQuery.system = { $in: actor.assignedSystems || [] };
      const imported = await InventoryItem.find(importedQuery).sort({ system: 1, itemName: 1 }).lean();
      const inventoryRows = imported.map((record) => [
        'Control Systems Inventory', record.srNo || record.itemName, record.healthConditionStatus || '—',
        Number(record.spareQty ?? record.qty ?? 0), record.approvalStatus === 'approved' ? 'Verified' : 'Not verified', '',
        record.custodianUserId && record.custodianName ? `${record.custodianUserId} : ${record.custodianName}` : record.custodianUserId || record.custodianName || record.custodian,
      ]);
      return [...equipmentRows, ...inventoryRows];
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

export function serializeReportCsv(headers, rows, metadata) {
  const preamble = metadata ? [
    ['Satish Dhawan Space Centre (SDSC SHAR)'],
    ['Digital Spare and Consumables Management System'],
    [metadata.title],
    [`Generated: ${metadata.generatedAt instanceof Date ? metadata.generatedAt.toISOString() : metadata.generatedAt}`],
    [],
  ] : [];
  return `\uFEFF${[...preamble, headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

function reportError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function parseReportDate(value, label, endOfDay = false) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw reportError(`${label} must be a valid date in YYYY-MM-DD format.`);
  }
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw reportError(`${label} must be a valid calendar date.`);
  }
  return date.getTime();
}

export function filterReportRows(headers, rows, dateIndex, filters = {}) {
  const search = filters.search === undefined ? '' : filters.search;
  if (typeof search !== 'string' || search.length > 200) throw reportError('Report search text must be 200 characters or fewer.');
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const location = filters.location === undefined ? '' : filters.location;
  if (typeof location !== 'string' || location.length > 200) throw reportError('Location filter must be 200 characters or fewer.');
  const from = parseReportDate(filters.fromDate, 'From date');
  const to = parseReportDate(filters.toDate, 'To date', true);
  if (from !== null && to !== null && from > to) throw reportError('From date must be on or before To date.');
  if ((from !== null || to !== null) && dateIndex === undefined) {
    throw reportError('Date filtering is not available for this current stock summary.');
  }
  const filtered = rows.filter((row) => {
    if (normalizedSearch && !row.some((value) => String(value ?? '').toLocaleLowerCase().includes(normalizedSearch))) return false;
    if (location.trim() && headers.indexOf('Location') >= 0
      && !String(row[headers.indexOf('Location')] ?? '').toLocaleLowerCase().includes(location.trim().toLocaleLowerCase())) return false;
    if (from === null && to === null) return true;
    const dateValue = row[dateIndex];
    const timestamp = dateValue instanceof Date ? dateValue.getTime() : new Date(dateValue).getTime();
    if (Number.isNaN(timestamp)) return false;
    return (from === null || timestamp >= from) && (to === null || timestamp <= to);
  });
  return { rows: filtered, totalRows: rows.length, matchedRows: filtered.length };
}

export async function getReportData(reportId, actor, filters = {}) {
  const report = REPORTS[reportId];
  if (!report) {
    throw reportError('Select a supported report.', 404);
  }
  const sourceRows = await report.rows(actor);
  const filtered = filterReportRows(report.headers, sourceRows, report.dateIndex, filters);
  const commonColumns = ['Stage', 'Approved By (ID : Name)', 'Custodian'];
  const extraColumns = commonColumns.filter((column) => !report.headers.includes(column));
  const columns = [...report.headers, ...extraColumns];
  const statusColumn = report.headers.findIndex((column) => /^(status|approval status)$/i.test(column));
  const rows = filtered.rows.map((row) => [
    ...row,
    ...extraColumns.map((column) => column === 'Stage' && statusColumn >= 0 ? row[statusColumn] : ''),
  ]);
  const title = reportId.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  return {
    filename: `${reportId}-${new Date().toISOString().slice(0, 10)}.csv`,
    title,
    organization: 'SDSC SHAR',
    headers: columns,
    rows,
    totalRows: filtered.totalRows,
    matchedRows: filtered.matchedRows,
    dateFilteringAvailable: report.dateIndex !== undefined,
    locationFilteringAvailable: report.locationIndex !== undefined,
  };
}

export async function generateReport(reportId, actor, filters = {}) {
  const data = await getReportData(reportId, actor, filters);
  return {
    filename: data.filename,
    title: data.title,
    headers: data.headers,
    rows: data.rows,
    totalRows: data.totalRows,
    matchedRows: data.matchedRows,
    dateFilteringAvailable: data.dateFilteringAvailable,
    locationFilteringAvailable: data.locationFilteringAvailable,
    content: serializeReportCsv(data.headers, data.rows, { title: `${data.organization} - ${data.title}`, generatedAt: new Date() }),
  };
}
