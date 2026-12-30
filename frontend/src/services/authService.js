import api from './api.js';

export const authService = {
  async login(credentials) {
    const { data } = await api.post('/auth/login', credentials);
    return data.data.user;
  },
  async me() {
    const { data } = await api.get('/auth/me');
    return data.data.user;
  },
  async logout() {
    await api.post('/auth/logout');
  },
  async changePassword(passwords) {
    const { data } = await api.post('/auth/change-password', passwords);
    return data.message;
  },
  async requestPasswordReset(email) {
    const { data } = await api.post('/auth/forgot-password', { email });
    return data.message;
  },
  async resetPassword(token, password) {
    const { data } = await api.post('/auth/reset-password', { token, password });
    return data.message;
  },
};
