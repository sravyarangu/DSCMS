import InventoryItem from '../models/InventoryItem.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { ROLES } from '../config/roles.js';
import { createInventoryAlertNotification } from './notificationService.js';
import { getPostedReceiptDatesByPoReference, getShelfLifeEndDate, daysUntilExpiry, parseShelfLifeDuration } from './shelfLifeService.js';
import { normalizeMasterValue } from '../utils/normalizeMasterValue.js';

export { getShelfLifeEndDate };

const DEFAULT_SHELF_LIFE_WARNING_DAYS = 30;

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
  const alerts = createAlerts(recordsWithPurchaseDates, now, warningDays);
  const [administrators, custodians] = await Promise.all([
    User.find({ role: ROLES.ADMINISTRATIVE, isActive: true }).select('_id email').lean(),
    User.find({
      _id: { $in: records.map(({ custodianUser }) => custodianUser).filter(Boolean) },
      role: ROLES.ENGINEER,
      isActive: true,
    }).select('_id email').lean(),
  ]);
  const recipientsById = new Map([...administrators, ...custodians].map((user) => [user._id.toString(), user]));
  const recordsById = new Map(recordsWithPurchaseDates.map((record) => [String(record._id), record]));
  const activeRecipientKeys = [];
  let createdOrReactivated = 0;
  for (const alert of alerts) {
    const record = recordsById.get(alert.recordId);
    const recipientIds = [
      ...administrators.map(({ _id }) => _id),
      ...(record?.custodianUser ? [record.custodianUser] : []),
    ];
    for (const recipientId of new Set(recipientIds.map(String))) {
      const recipient = recipientsById.get(recipientId);
      if (!recipient) continue;
      activeRecipientKeys.push({ recipient: recipientId, dedupeKey: alert.dedupeKey });
      const existing = await Notification.findOne({
        recipient: recipient._id,
        dedupeKey: alert.dedupeKey,
      }).select('_id isActive').lean();
      if (!existing?.isActive) createdOrReactivated += 1;
      const { recordId, ...notification } = alert;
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
