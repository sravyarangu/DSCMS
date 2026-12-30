import api from './api.js';

export const reportService = {
  async download(reportId) {
    const endpoint = reportId === 'audit-trail' ? '/audit/export' : `/reports/${reportId}`;
    const { data } = await api.get(endpoint, { responseType: 'blob' });
    return data;
  },
};
