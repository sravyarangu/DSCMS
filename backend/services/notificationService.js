import Notification from '../models/Notification.js';
import ItemIssueRequest from '../models/ItemIssueRequest.js';
import User from '../models/User.js';
import { ROLES } from '../config/roles.js';
import { isEmailConfigured, sendWorkflowNotificationEmail } from './emailService.js';

async function persistAndEmail(recipient, notification) {
  const emailConfigured = isEmailConfigured();
  const [created] = await Notification.create([{
    recipient: recipient._id,
    ...notification,
    emailStatus: emailConfigured ? 'pending' : 'not_configured',
  }]);
  if (!emailConfigured) return { emailStatus: 'not_configured' };
  if (!recipient.email) {
    await Notification.updateOne({ _id: created._id }, {
      $set: { emailStatus: 'failed', emailError: 'Recipient has no email address.' },
    });
    return { emailStatus: 'failed' };
  }

  try {
    await sendWorkflowNotificationEmail(recipient.email, notification.title, notification.message, notification.link);
    await Notification.updateOne({ _id: created._id }, { $set: { emailStatus: 'sent', emailError: '' } });
    return { emailStatus: 'sent' };
  } catch (error) {
    await Notification.updateOne({ _id: created._id }, {
      $set: { emailStatus: 'failed', emailError: error.message },
    });
    return { emailStatus: 'failed' };
  }
}

async function notifyUsers(userIds, notification) {
  const uniqueIds = [...new Set(userIds.filter(Boolean).map((id) => String(id)))];
  const recipients = await User.find({ _id: { $in: uniqueIds }, isActive: true })
    .select('_id email')
    .lean();
  const results = await Promise.all(recipients.map((recipient) => persistAndEmail(recipient, notification)));
  return {
    notified: recipients.length,
    emailFailed: results.filter(({ emailStatus }) => emailStatus === 'failed').length,
    emailNotConfigured: results.filter(({ emailStatus }) => emailStatus === 'not_configured').length,
  };
}

export async function createInventoryAlertNotification(recipient, notification) {
  let record = await Notification.findOne({
    recipient: recipient._id,
    dedupeKey: notification.dedupeKey,
  });
  if (record?.isActive) {
    const messageChanged = record.title !== notification.title
      || record.message !== notification.message
      || record.link !== notification.link;
    if (messageChanged) {
      record.title = notification.title;
      record.message = notification.message;
      record.link = notification.link;
      await record.save();
    }
    if (!isEmailConfigured() || (record.emailStatus === 'sent' && !messageChanged)) return;
    record.emailStatus = 'pending';
    record.emailError = '';
    await record.save();
  } else if (record) {
    record.set({
      ...notification,
      isActive: true,
      readAt: null,
      emailStatus: isEmailConfigured() ? 'pending' : 'not_configured',
      emailError: '',
    });
    await record.save();
  } else {
    try {
      [record] = await Notification.create([{
        recipient: recipient._id,
        ...notification,
        type: 'inventory-alert',
        emailStatus: isEmailConfigured() ? 'pending' : 'not_configured',
      }]);
    } catch (error) {
      if (error.code !== 11000) throw error;
      record = await Notification.findOne({ recipient: recipient._id, dedupeKey: notification.dedupeKey });
      if (record?.isActive) return;
      if (!record) throw error;
      record.set({
        ...notification,
        isActive: true,
        readAt: null,
        emailStatus: isEmailConfigured() ? 'pending' : 'not_configured',
        emailError: '',
      });
      await record.save();
    }
  }

  if (!isEmailConfigured()) return;
  if (!recipient.email) {
    record.emailStatus = 'failed';
    record.emailError = 'Recipient has no email address.';
    await record.save();
    return;
  }
  try {
    await sendWorkflowNotificationEmail(recipient.email, notification.title, notification.message, notification.link);
    record.emailStatus = 'sent';
    record.emailError = '';
  } catch (error) {
    record.emailStatus = 'failed';
    record.emailError = error.message;
  }
  await record.save();
}

export async function notifyHealthConditionBad(inventoryItem) {
  const recipientCriteria = [
    { role: ROLES.ADMINISTRATIVE },
    {
      role: ROLES.SUPERVISOR,
      $or: [
        { section: /^Control System$/i },
        { department: /^Control System$/i },
      ],
    },
  ];
  if (inventoryItem.custodianUser) recipientCriteria.push({ _id: inventoryItem.custodianUser });
  const recipients = await User.find({
    isActive: true,
    $or: recipientCriteria,
  }).select('_id email').lean();
  const dedupeKey = `health-condition-bad:${inventoryItem._id}`;
  const notification = {
    dedupeKey,
    title: `Bad health condition: ${inventoryItem.itemName}`,
    message: `${inventoryItem.system}${inventoryItem.subsystem ? ` / ${inventoryItem.subsystem}` : ''} item ${inventoryItem.itemName} was marked Bad.`,
    link: '/functions/control-systems/inventory-upload',
  };
  await Promise.all(recipients.map((recipient) => createInventoryAlertNotification(recipient, notification)));
  const storedNotifications = await Notification.find({
    recipient: { $in: recipients.map(({ _id }) => _id) },
    dedupeKey,
    isActive: true,
  }).select('emailStatus').lean();
  return {
    notified: storedNotifications.length,
    emailFailed: storedNotifications.filter(({ emailStatus }) => emailStatus === 'failed').length,
    emailNotConfigured: storedNotifications.filter(({ emailStatus }) => emailStatus === 'not_configured').length,
  };
}

export async function clearHealthConditionBadNotification(inventoryItemId) {
  await Notification.updateMany({
    dedupeKey: `health-condition-bad:${inventoryItemId}`,
    isActive: true,
  }, { $set: { isActive: false } });
}

async function getRequestForNotification(id) {
  const request = await ItemIssueRequest.findById(id)
    .populate('requestedBy', '_id userId name email')
    .populate('approvedBy', '_id userId name email')
    .lean();
  if (!request) throw new Error('Item request not found while creating notifications.');
  return request;
}

export async function notifyItemRequestSubmitted(id) {
  const request = await getRequestForNotification(id);
  return notifyUsers([request.approvedBy?._id], {
    type: 'workflow',
    title: `Item Request ${request.requestId} needs approval`,
    message: `${request.requestedBy?.name || 'A user'} submitted a request for ${request.system} / ${request.subsystem}.`,
    link: '/functions/item-request',
  });
}

export async function notifyItemRequestDecision(id, decision) {
  const request = await getRequestForNotification(id);
  const administrators = await User.find({ role: ROLES.ADMINISTRATIVE, isActive: true }).select('_id').lean();
  return notifyUsers([
    request.requestedBy?._id,
    ...administrators.map(({ _id }) => _id),
  ], {
    type: 'workflow',
    title: `Item Request ${request.requestId} ${decision}`,
    message: `${request.requestId} for ${request.system} / ${request.subsystem} was ${decision}.`,
    link: '/functions/item-request',
  });
}

export async function listNotifications(userId) {
  return Notification.find({ recipient: userId, isActive: true })
    .sort({ createdAt: -1 })
    .limit(50)
    .select('type title message link readAt emailStatus emailError createdAt')
    .lean();
}

export async function markNotificationRead(id, userId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: id, recipient: userId, isActive: true },
    { $set: { readAt: new Date() } },
    { new: true },
  ).select('type title message link readAt emailStatus emailError createdAt').lean();
  if (!notification) {
    const error = new Error('Notification not found.');
    error.status = 404;
    throw error;
  }
  return notification;
}

export async function markAllNotificationsRead(userId) {
  const readAt = new Date();
  const result = await Notification.updateMany(
    { recipient: userId, isActive: true, readAt: null },
    { $set: { readAt } },
  );
  return { updatedCount: result.modifiedCount || 0, readAt };
}
