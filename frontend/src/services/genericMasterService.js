import api from './api.js';

function formFor(values = {}, files = {}) {
  const form = new FormData();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== null) form.append(key, value instanceof Date ? value.toISOString() : String(value));
  });
  Object.entries(files).forEach(([key, file]) => { if (file) form.append(key, file); });
  return form;
}

export const genericMasterService = {
  async list(type, search = '') {
    const { data } = await api.get(`/generics/${type}`, { params: { search } });
    return data.data.records;
  },
  async create(type, values, files = {}) {
    const { data } = await api.post(`/generics/${type}`, formFor(values, files));
    return data.data.record;
  },
  async update(type, id, values, files = {}) {
    const { data } = await api.patch(`/generics/${type}/${id}`, formFor(values, files));
    return data.data.record;
  },
  async remove(type, id) {
    const { data } = await api.delete(`/generics/${type}/${id}`);
    return data;
  },
  async databaseInfo() {
    const { data } = await api.get('/generics/dba');
    return data.data;
  },
  fileUrl(id, kind) { return `${api.defaults.baseURL}/generics/locations/${id}/files/${kind}`; },
};
