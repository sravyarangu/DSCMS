import api from './api.js';

export const reportService = {
  async preview(reportId, filters = {}) {
    const endpoint = reportId === 'audit-trail' ? '/audit/export' : `/reports/${reportId}`;
    const { data } = await api.get(endpoint, { params: { ...filters, format: 'json' } });
    return data.data;
  },
  async download(reportId, filters = {}, format = 'xlsx') {
    const endpoint = reportId === 'audit-trail' ? '/audit/export' : `/reports/${reportId}`;
    const { data } = await api.get(endpoint, { params: { ...filters, format }, responseType: 'blob' });
    return data;
  },
};
