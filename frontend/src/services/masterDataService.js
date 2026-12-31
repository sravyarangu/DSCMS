import api from './api.js';

export const masterDataService = {
  async listSystems() {
    const { data } = await api.get('/master-data/systems');
    return data.data.systems;
  },
  async createSystem(record) {
    const { data } = await api.post('/master-data/systems', record);
    return data.data.system;
  },
  async updateSystem(id, changes) {
    const { data } = await api.patch(`/master-data/systems/${id}`, changes);
    return data.data.system;
  },
  async approveSystem(id) {
    const { data } = await api.post(`/master-data/systems/${id}/approve`);
    return data.data.system;
  },
  async listSubsystems() {
    const { data } = await api.get('/master-data/subsystems');
    return data.data.subsystems;
  },
  async createSubsystem(record) {
    const { data } = await api.post('/master-data/subsystems', record);
    return data.data.subsystem;
  },
  async updateSubsystem(id, changes) {
    const { data } = await api.patch(`/master-data/subsystems/${id}`, changes);
    return data.data.subsystem;
  },
  async deleteSubsystem(id) {
    const { data } = await api.delete(`/master-data/subsystems/${id}`);
    return data;
  },
  async approveSubsystem(id) {
    const { data } = await api.post(`/master-data/subsystems/${id}/approve`);
    return data.data.subsystem;
  },
  async listHealthConditions() {
    const { data } = await api.get('/master-data/health-conditions');
    return data.data.conditions;
  },
  async createHealthCondition(record) {
    const { data } = await api.post('/master-data/health-conditions', record);
    return data.data.condition;
  },
  async updateHealthCondition(id, changes) {
    const { data } = await api.patch(`/master-data/health-conditions/${id}`, changes);
    return data.data.condition;
  },
  async approveHealthCondition(id) {
    const { data } = await api.post(`/master-data/health-conditions/${id}/approve`);
    return data.data.condition;
  },
  async listCurrencies(filters) {
    const { data } = await api.get('/master-data/currencies', { params: filters });
    return data.data;
  },
  async createCurrency(record) {
    const { data } = await api.post('/master-data/currencies', record);
    return data.data.currency;
  },
  async updateCurrency(id, changes) {
    const { data } = await api.patch(`/master-data/currencies/${id}`, changes);
    return data.data.currency;
  },
  async approveCurrency(id) {
    const { data } = await api.post(`/master-data/currencies/${id}/approve`);
    return data.data.currency;
  },
  async downloadCurrencyImportTemplate() {
    const { data } = await api.get('/master-data/currencies/import-template', { responseType: 'blob' });
    return data;
  },
  async previewCurrencyImport(file) {
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post('/master-data/currencies/import/preview', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data.records;
  },
  async importCurrencies(file) {
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post('/master-data/currencies/import', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async deleteCurrency(id) {
    const { data } = await api.delete(`/master-data/currencies/${id}`);
    return data;
  },
  async downloadVendorImportTemplate() {
    const { data } = await api.get('/master-data/vendors/import-template', { responseType: 'blob' });
    return data;
  },
  async previewVendorImport(file) {
    const form = new FormData(); form.append('file', file);
    const { data } = await api.post('/master-data/vendors/import/preview', form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return data.data.rows;
  },
  async importVendors(file) {
    const form = new FormData(); form.append('file', file);
    const { data } = await api.post('/master-data/vendors/import', form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return data;
  },
  async listVendors() {
    const { data } = await api.get('/master-data/vendors');
    return data.data.vendors;
  },
  async approveVendor(id) {
    const { data } = await api.post(`/master-data/vendors/${id}/approve`);
    return data.data.vendor;
  },
  async updateVendor(id, changes) {
    const { data } = await api.patch(`/master-data/vendors/${id}`, changes);
    return data.data.vendor;
  },
};
