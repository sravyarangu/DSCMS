import api from './api.js';

export const itemIssueRequestService = {
  async getOptions() {
    const { data } = await api.get('/item-issue-requests/options');
    return data.data;
  },
  async list(search = '') {
    const { data } = await api.get('/item-issue-requests', { params: search ? { q: search } : {} });
    return data.data.requests;
  },
  async create(payload) {
    const { data } = await api.post('/item-issue-requests', payload);
    return data.data.issueRequest;
  },
  async update(id, payload) {
    const { data } = await api.put(`/item-issue-requests/${id}`, payload);
    return data.data.issueRequest;
  },
  async submit(id) {
    await api.post(`/item-issue-requests/${id}/submit`);
  },
  async approve(id, comments = '') {
    await api.post(`/item-issue-requests/${id}/approve`, { comments });
  },
  async reject(id, comments = '') {
    await api.post(`/item-issue-requests/${id}/reject`, { comments });
  },
  async return(id, comments = '') {
    await api.post(`/item-issue-requests/${id}/return`, { comments });
  },
  async post(id) {
    await api.post(`/item-issue-requests/${id}/post`);
  },
};
