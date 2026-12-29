import api from './api.js';

export const equipmentIssueService = {
  async getOptions() {
    const { data } = await api.get('/equipment-issues/options');
    return data.data;
  },
  async list(search = '') {
    const { data } = await api.get('/equipment-issues', { params: search ? { q: search } : {} });
    return data.data.requests;
  },
  async create(payload) {
    const { data } = await api.post('/equipment-issues', payload);
    return data.data.issue;
  },
  async update(id, payload) {
    const { data } = await api.put(`/equipment-issues/${id}`, payload);
    return data.data.issue;
  },
  async submit(id) {
    await api.post(`/equipment-issues/${id}/submit`);
  },
  async approve(id, comments = '') {
    await api.post(`/equipment-issues/${id}/approve`, { comments });
  },
  async reject(id, comments = '') {
    await api.post(`/equipment-issues/${id}/reject`, { comments });
  },
  async return(id, comments = '') {
    await api.post(`/equipment-issues/${id}/return`, { comments });
  },
  async post(id) {
    await api.post(`/equipment-issues/${id}/post`);
  },
};
