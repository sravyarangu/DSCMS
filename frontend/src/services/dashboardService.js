import api from './api.js';

export const dashboardService = {
  async getSummary() {
    const { data } = await api.get('/dashboard/summary');
    return data.data;
  },
  async getInventoryDistribution() {
    const { data } = await api.get('/dashboard/inventory-distribution');
    return data.data;
  },
  async getRecentTransactions() {
    const { data } = await api.get('/dashboard/recent-transactions');
    return data.data.transactions;
  },
  async getSectionDistribution(section) {
    const { data } = await api.get('/dashboard/section-distribution', {
      params: section ? { section } : {},
    });
    return data.data;
  },
};
