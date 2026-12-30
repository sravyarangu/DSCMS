import { listNotifications, markNotificationRead } from '../services/notificationService.js';

export async function list(request, response) {
  const notifications = await listNotifications(request.user._id);
  return response.json({ success: true, data: { notifications } });
}

export async function markRead(request, response) {
  const notification = await markNotificationRead(request.params.id, request.user._id);
  return response.json({ success: true, data: { notification } });
}
