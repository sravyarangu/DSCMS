import api from './api.js';

export const accessControlService = {
  async listUsers() {
    const { data } = await api.get('/access-control/users');
    return data.data.users;
  },
  async createUser(user) {
    const { data } = await api.post('/access-control/users', user);
    return data.data.user;
  },
  async updateUser(id, changes) {
    const { data } = await api.patch(`/access-control/users/${id}`, changes);
    return data.data.user;
  },
  async getRoles() {
    const { data } = await api.get('/access-control/roles');
    return data.data;
  },
  async updateRole(name, permissions) {
    const { data } = await api.put(`/access-control/roles/${encodeURIComponent(name)}`, { permissions });
    return data.data.role;
  },
  async listAuditLogs() {
    const { data } = await api.get('/audit');
    return data.data.auditLogs;
  },
};
