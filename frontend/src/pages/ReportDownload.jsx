import { useState } from 'react';
import ErrorState from '../components/common/ErrorState.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { reportService } from '../services/reportService.js';

function downloadFile(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default function ReportDownload({ title, reportId }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function generateReport() {
    setWorking(true);
    setError('');
    setMessage('');
    try {
      const report = await reportService.download(reportId);
      downloadFile(report, `${reportId}-${new Date().toISOString().slice(0, 10)}.csv`);
      setMessage('Report generated and downloaded as CSV.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || `${title} report could not be generated.`);
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        title={title}
        eyebrow="REPORTS"
        description="Generate a current report from database records. The CSV file can be opened in Excel."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Reports' }, { label: title }]}
      />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}
      <section className="panel">
        <div className="panel__heading"><div><h2>{title} report</h2><p>Data is read from the active MongoDB records when you generate the report.</p></div></div>
        <div className="form-actions">
          <button className="button button--primary" type="button" onClick={generateReport} disabled={working}>
            {working ? 'Generating…' : 'Generate and download CSV'}
          </button>
        </div>
      </section>
    </div>
  );
}
