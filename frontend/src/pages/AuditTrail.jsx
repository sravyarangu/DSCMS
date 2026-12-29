import { useEffect, useState } from 'react';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { accessControlService } from '../services/accessControlService.js';

export default function AuditTrail() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    accessControlService.listAuditLogs()
      .then(setRecords)
      .catch((requestError) => setError(requestError.response?.data?.message || 'Audit history could not be loaded.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="page-stack">
      <PageHeader title="Audit Trail" eyebrow="REPORTS" description="Read-only history of user and transaction actions." />
      {error && <ErrorState message={error} />}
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
