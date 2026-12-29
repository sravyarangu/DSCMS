import api from './api.js';

export const consumableIssueService = {
  async getOptions() {
    const { data } = await api.get('/consumable-issues/options');
    return data.data;
  },
  async list(search = '') {
    const { data } = await api.get('/consumable-issues', { params: search ? { q: search } : {} });
    return data.data.issues;
  },
  async create(payload) {
    const { data } = await api.post('/consumable-issues', payload);
    return data.data.issue;
  },
  async update(id, payload) {
    const { data } = await api.put(`/consumable-issues/${id}`, payload);
    return data.data.issue;
  },
  async submit(id) {
    await api.post(`/consumable-issues/${id}/submit`);
  },
  async approve(id, comments = '') {
    await api.post(`/consumable-issues/${id}/approve`, { comments });
  },
  async reject(id, comments = '') {
    await api.post(`/consumable-issues/${id}/reject`, { comments });
  },
  async return(id, comments = '') {
    await api.post(`/consumable-issues/${id}/return`, { comments });
  },
  async post(id) {
    await api.post(`/consumable-issues/${id}/post`);
  },
};
