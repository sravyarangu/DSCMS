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
};
