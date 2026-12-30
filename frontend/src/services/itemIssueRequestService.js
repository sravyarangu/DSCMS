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
    const { data } = await api.post(`/item-issue-requests/${id}/submit`);
    return data.message;
  },
  async approve(id, comments = '') {
    const { data } = await api.post(`/item-issue-requests/${id}/approve`, { comments });
    return data.message;
  },
  async reject(id, comments = '') {
    const { data } = await api.post(`/item-issue-requests/${id}/reject`, { comments });
    return data.message;
  },
  async return(id, comments = '') {
    const { data } = await api.post(`/item-issue-requests/${id}/return`, { comments });
    return data.message;
  },
  async post(id) {
    await api.post(`/item-issue-requests/${id}/post`);
  },
};
