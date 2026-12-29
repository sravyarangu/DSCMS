import api from './api.js';

export const purchaseOrderService = {
  async getOptions() {
    const { data } = await api.get('/purchase-orders/options');
    return data.data;
  },
  async list(search = '') {
    const { data } = await api.get('/purchase-orders', { params: search ? { q: search } : {} });
    return data.data.purchaseOrders;
  },
  async create(formData) {
    const { data } = await api.post('/purchase-orders', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data.purchaseOrder;
  },
  async update(id, formData) {
    const { data } = await api.put(`/purchase-orders/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data.purchaseOrder;
  },
  async remove(id) {
    await api.delete(`/purchase-orders/${id}`);
  },
  async getAttachment(id, download) {
    const { data } = await api.get(`/purchase-orders/${id}/attachment`, {
      params: { download: String(download) },
      responseType: 'blob',
    });
    return data;
  },
};
