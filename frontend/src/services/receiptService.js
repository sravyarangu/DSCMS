import api from './api.js';

export const receiptService = {
  async getOptions() {
    const { data } = await api.get('/receipts/options');
    return data.data;
  },
  async list(search = '') {
    const { data } = await api.get('/receipts', { params: search ? { q: search } : {} });
    return data.data.receipts;
  },
  async create(payload) {
    const { data } = await api.post('/receipts', payload);
    return data.data.receipt;
  },
  async update(id, payload) {
    const { data } = await api.put(`/receipts/${id}`, payload);
    return data.data.receipt;
  },
  async submit(id) {
    const { data } = await api.post(`/receipts/${id}/submit`);
    return data.data.receipt;
  },
  async approve(id, comments = '') {
    const { data } = await api.post(`/receipts/${id}/approve`, { comments });
    return data.data.receipt;
  },
  async reject(id, comments = '') {
    const { data } = await api.post(`/receipts/${id}/reject`, { comments });
    return data.data.receipt;
  },
  async return(id, comments = '') {
    const { data } = await api.post(`/receipts/${id}/return`, { comments });
    return data.data.receipt;
  },
  async post(id) {
    const { data } = await api.post(`/receipts/${id}/post`);
    return data.data.receipt;
  },
};
