import api from './api.js';

export const itemService = {
  async search(query) {
    const { data } = await api.get('/items/help', { params: { q: query } });
    return data.data;
  },
  async getById(id) {
    const { data } = await api.get(`/items/${id}`);
    return data.data.item;
  },
};
