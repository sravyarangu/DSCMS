import api from './api.js';

function workbookForm(file, assignments = {}) {
  const form = new FormData();
  form.append('file', file);
  if (assignments.defaultCustodianUserId) {
    form.append('defaultCustodianUserId', assignments.defaultCustodianUserId);
  }
  if (Object.keys(assignments.custodianOverrides || {}).length) {
    form.append('custodianOverrides', JSON.stringify(assignments.custodianOverrides));
  }
  return form;
}

export const controlSystemInventoryService = {
  async getOptions() {
    const { data } = await api.get('/control-systems/inventory/options');
    return data.data;
  },
  async downloadTemplate(variant, customHeaders = [], excludedHeaders = []) {
    const { data } = await api.get('/control-systems/inventory/template', {
      params: { variant, customHeaders: JSON.stringify(customHeaders), excludedHeaders: JSON.stringify(excludedHeaders) },
      responseType: 'blob',
    });
    return data;
  },
  async preview(file, assignments) {
    const { data } = await api.post('/control-systems/inventory/preview', workbookForm(file, assignments), {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data.preview;
  },
  async confirmImport(file, assignments) {
    const { data } = await api.post('/control-systems/inventory/import', workbookForm(file, assignments), {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async getRecords(filters) {
    const { data } = await api.get('/control-systems/inventory/records', { params: filters });
    return data.data;
  },
  async updateHealthCondition(id, healthConditionStatus) {
    const { data } = await api.patch(`/control-systems/inventory/records/${id}/health-condition`, { healthConditionStatus });
    return data;
  },
  async getHistory() {
    const { data } = await api.get('/control-systems/inventory/history');
    return data.data.imports;
  },
};
