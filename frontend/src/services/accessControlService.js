import api from './api.js';

export const accessControlService = {
  async listUsers(filters = {}) {
    const { data } = await api.get('/access-control/users', { params: filters });
    return data.data.users;
  },
  async getUserOptions() {
    const { data } = await api.get('/access-control/users/options');
    return data.data;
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
