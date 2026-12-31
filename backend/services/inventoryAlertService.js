import InventoryItem from '../models/InventoryItem.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { ROLES } from '../config/roles.js';
import { createInventoryAlertNotification } from './notificationService.js';
import { getPostedReceiptDatesByPoReference, getShelfLifeEndDate, daysUntilExpiry, parseShelfLifeDuration } from './shelfLifeService.js';
import { normalizeMasterValue } from '../utils/normalizeMasterValue.js';

export { getShelfLifeEndDate };

const DEFAULT_SHELF_LIFE_WARNING_DAYS = 30;

export function engineerMatchesInventoryAssignment(engineer, record) {
  const systemMatch = (engineer.assignedSystems || []).some((value) => normalizeMasterValue(value?.name || value) === normalizeMasterValue(record.system));
  const assignedSubSystems = engineer.assignedSubSystems || [];
  const subsystemMatch = !record.subsystem || !assignedSubSystems.length
    || assignedSubSystems.some((value) => normalizeMasterValue(value?.name || value) === normalizeMasterValue(record.subsystem));
  return systemMatch && subsystemMatch;
}

export function getInventoryAlertRecipientIds(alertRecords, engineers) {
  const recipients = engineers.filter((engineer) => alertRecords.some((record) => {
    const custodianId = record.custodianUser?._id || record.custodianUser;
    return (custodianId && String(custodianId) === String(engineer._id))
      || engineerMatchesInventoryAssignment(engineer, record);
  }));
  return [...new Set(recipients.map(({ _id }) => String(_id)))];
}

export function groupLowStockAlerts(generatedAlerts, records) {
  const lowStockGroups = new Map();
  const alerts = [];
  for (const alert of generatedAlerts) {
    if (!alert.dedupeKey.startsWith('low-stock:')) { alerts.push(alert); continue; }
    const record = records.find(({ _id }) => String(_id) === alert.recordId);
    const groupKey = `${normalizeMasterValue(record?.system)}:${normalizeMasterValue(record?.subsystem)}`;
    const group = lowStockGroups.get(groupKey) || {
      dedupeKey: `low-stock-group:${groupKey}`, recordIds: [], records: [],
      title: `Low spare stock: ${record?.system}${record?.subsystem ? ` / ${record.subsystem}` : ''}`,
    };
    group.recordIds.push(alert.recordId);
    group.records.push(`${record?.itemName}: ${record?.spareQty ?? Math.max(0, (record?.availableQuantity || 0) - (record?.reservedQuantity || 0))} available`);
    lowStockGroups.set(groupKey, group);
  }
  for (const group of lowStockGroups.values()) {
    alerts.push({ ...group, message: `${group.records.length} item(s) at or below minimum: ${group.records.slice(0, 5).join('; ')}${group.records.length > 5 ? `; and ${group.records.length - 5} more` : ''}. Review stock.` });
  }
  return alerts;
}

export function createAlerts(records, now, warningDays = DEFAULT_SHELF_LIFE_WARNING_DAYS) {
  const alerts = [];
  for (const record of records) {
    const identity = `${record.system} / ${record.subsystem || 'No Subsystem'} — ${record.itemName}`;
    const imported = Boolean(record.importId);
    const available = imported
      ? record.spareQty
      : Math.max(0, (record.availableQuantity || 0) - (record.reservedQuantity || 0));
    const minimum = imported
      ? record.minimumSpareQty
      : record.reorderLevel ?? record.minimumStock;
    if (Number.isFinite(available) && Number.isFinite(minimum) && available <= minimum) {
      alerts.push({
        dedupeKey: `low-stock:${record._id}`,
        recordId: String(record._id),
        title: `Low spare stock: ${record.itemName}`,
        message: `${identity} has ${available} spare(s), at or below the minimum of ${minimum}.`,
      });
    }
    if (!imported) continue;
    const shelfLife = String(record.serviceShelfLife || '').trim();
    if (!shelfLife) continue;
    if (!parseShelfLifeDuration(shelfLife)) {
      alerts.push({
        dedupeKey: `shelf-life-duration:${record._id}`,
        recordId: String(record._id),
        title: `Shelf-life duration needs review: ${record.itemName}`,
        message: `${identity} has an unrecognized shelf-life duration "${shelfLife}". Use a numeric duration such as "15 years" or "24 months"; expiry was not guessed.`,
      });
      continue;
    }
    if (!record.purchaseDate) {
      alerts.push({
        dedupeKey: `shelf-life-purchase-date:${record._id}`,
        recordId: String(record._id),
        title: `Purchase date unavailable: ${record.itemName}`,
        message: `${identity} has a ${shelfLife} shelf life but no posted Receipt date could be found for PO Ref "${record.poRef || 'blank'}". Expiry was not guessed.`,
      });
      continue;
    }
    const endDate = getShelfLifeEndDate(record);
    if (!endDate) {
      alerts.push({
        dedupeKey: `shelf-life-duration:${record._id}`,
        recordId: String(record._id),
        title: `Shelf-life duration needs review: ${record.itemName}`,
        message: `${identity} has a shelf-life duration that cannot be calculated. Review the receipt date and duration before relying on an expiry date.`,
      });
      continue;
    }
    const remainingDays = daysUntilExpiry(endDate, now);
    if (remainingDays <= warningDays) {
      alerts.push({
        dedupeKey: `shelf-life:${record._id}`,
        recordId: String(record._id),
        title: `Shelf life ${remainingDays < 0 ? 'expired' : 'ending soon'}: ${record.itemName}`,
        message: `${identity} reaches the end of its ${record.serviceShelfLife} service life on ${endDate.toISOString().slice(0, 10)} (${remainingDays < 0 ? `${Math.abs(remainingDays)} day(s) overdue` : `${remainingDays} day(s) remaining`}).`,
      });
    }
  }
  return alerts;
}

export async function evaluateInventoryAlerts(now = new Date()) {
  const warningDays = Number(process.env.SHELF_LIFE_ALERT_DAYS || DEFAULT_SHELF_LIFE_WARNING_DAYS);
  if (!Number.isInteger(warningDays) || warningDays < 1 || warningDays > 3650) {
    throw new Error('SHELF_LIFE_ALERT_DAYS must be an integer from 1 to 3650.');
  }
  const records = await InventoryItem.find({
    $or: [
      { section: 'Control System', importId: { $exists: true } },
      { classification: 'spare_consumable', approvalStatus: 'approved' },
    ],
  }).select('_id importId section system subsystem itemName spareQty minimumSpareQty availableQuantity reservedQuantity minimumStock reorderLevel serviceShelfLife poRef custodianUser').lean();
  const purchaseDates = await getPostedReceiptDatesByPoReference(records);
  const recordsWithPurchaseDates = records.map((record) => ({
    ...record,
    purchaseDate: purchaseDates.get(normalizeMasterValue(record.poRef)) || null,
  }));
  const alerts = groupLowStockAlerts(createAlerts(recordsWithPurchaseDates, now, warningDays), recordsWithPurchaseDates);
  const engineers = await User.find({
    role: ROLES.ENGINEER,
    isActive: true,
  }).select('_id email assignedSystems assignedSubSystems').lean();
  const engineersById = new Map(engineers.map((user) => [String(user._id), user]));
  const recordsById = new Map(recordsWithPurchaseDates.map((record) => [String(record._id), record]));
  const activeRecipientKeys = [];
  let createdOrReactivated = 0;
  for (const alert of alerts) {
    const alertRecords = (alert.recordIds || [alert.recordId]).map((id) => recordsById.get(id)).filter(Boolean);
    const recipientIds = getInventoryAlertRecipientIds(alertRecords, engineers);
    for (const recipientId of recipientIds) {
      const recipient = engineersById.get(recipientId);
      if (!recipient) continue;
      activeRecipientKeys.push({ recipient: recipientId, dedupeKey: alert.dedupeKey });
      const existing = await Notification.findOne({
        recipient: recipient._id,
        dedupeKey: alert.dedupeKey,
      }).select('_id isActive').lean();
      if (!existing?.isActive) createdOrReactivated += 1;
      const { recordId, recordIds, records: groupedRecords, ...notification } = alert;
      await createInventoryAlertNotification(recipient, {
        ...notification,
        link: '/functions/control-systems/inventory-upload',
      });
    }
  }
  if (!activeRecipientKeys.length) {
    await Notification.updateMany({
      type: 'inventory-alert',
      isActive: true,
      dedupeKey: { $not: /^health-condition-bad:/ },
    }, { $set: { isActive: false } });
  } else {
    await Notification.updateMany({
      type: 'inventory-alert',
      isActive: true,
      $and: [
        { $nor: activeRecipientKeys },
        { dedupeKey: { $not: /^health-condition-bad:/ } },
      ],
    }, { $set: { isActive: false } });
  }
  return { alerts: alerts.length, notificationsCreatedOrReactivated: createdOrReactivated };
}

export function startInventoryAlertMonitor() {
  const intervalHours = Number(process.env.INVENTORY_ALERT_INTERVAL_HOURS || 6);
  if (!Number.isInteger(intervalHours) || intervalHours < 1 || intervalHours > 168) {
    throw new Error('INVENTORY_ALERT_INTERVAL_HOURS must be an integer from 1 to 168.');
  }
  const run = () => evaluateInventoryAlerts().catch((error) => {
    console.error('Unable to evaluate inventory alerts:', error.message);
  });
  void run();
  const timer = setInterval(run, intervalHours * 60 * 60 * 1000);
  timer.unref();
  return timer;
}
