import api from './api.js';

export const notificationService = {
  async list() {
    const { data } = await api.get('/notifications');
    return data.data.notifications;
  },
  async markRead(id) {
    const { data } = await api.post(`/notifications/${id}/read`);
    return data.data.notification;
  },
  async markAllRead() {
    const { data } = await api.post('/notifications/read-all');
    return data.data;
  },
};
