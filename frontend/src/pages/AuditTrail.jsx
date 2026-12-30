import { useEffect, useState } from 'react';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { accessControlService } from '../services/accessControlService.js';
import { reportService } from '../services/reportService.js';

export default function AuditTrail() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [exportMessage, setExportMessage] = useState('');

  async function exportAuditTrail() {
    setExporting(true);
    setError('');
    setExportMessage('');
    try {
      const report = await reportService.download('audit-trail');
      const url = window.URL.createObjectURL(report);
      const link = document.createElement('a');
      link.href = url;
      link.download = `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setExportMessage('Latest 500 audit records exported as CSV.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Audit history could not be exported.');
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    accessControlService.listAuditLogs()
      .then(setRecords)
      .catch((requestError) => setError(requestError.response?.data?.message || 'Audit history could not be loaded.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="page-stack">
      <PageHeader title="Audit Trail" eyebrow="REPORTS" description="Read-only history of user and transaction actions." actions={<button className="button button--outline" type="button" onClick={exportAuditTrail} disabled={exporting}>{exporting ? 'Exporting…' : 'Export latest 500 as CSV'}</button>} />
      {error && <ErrorState message={error} />}
      {exportMessage && <p className="form-success" role="status">{exportMessage}</p>}
      {loading ? <Loading label="Loading audit history…" /> : (
        <section className="panel"><div className="table-scroll"><table className="records-table">
          <thead><tr><th>Date / Time</th><th>User</th><th>Role</th><th>Action</th><th>Module</th><th>Record</th><th>Status</th><th>Remarks</th></tr></thead>
          <tbody>{records.map((record) => (
            <tr key={record._id}>
              <td>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(record.createdAt))}</td>
              <td>{record.userName}</td><td>{record.role}</td><td>{record.action}</td><td>{record.module}</td>
              <td>{record.recordId || '—'}</td><td>{record.status}</td><td>{record.remarks || '—'}</td>
            </tr>
          ))}</tbody>
        </table></div></section>
      )}
    </div>
  );
}
