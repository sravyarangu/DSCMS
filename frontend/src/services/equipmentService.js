import api from './api.js';

export const equipmentService = {
  async getOptions() {
    const { data } = await api.get('/equipment/options');
    return data.data;
  },
  async list(search = '') {
    const { data } = await api.get('/equipment', { params: search ? { q: search } : {} });
    return data.data.equipment;
  },
  async create(payload) {
    const { data } = await api.post('/equipment', payload);
    return data.data.equipment;
  },
  async update(id, payload) {
    const { data } = await api.put(`/equipment/${id}`, payload);
    return data.data.equipment;
  },
};
