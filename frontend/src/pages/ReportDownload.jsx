import { Download, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { reportService } from '../services/reportService.js';

const EMPTY_FILTERS = { search: '', location: '', fromDate: '', toDate: '' };

function downloadFile(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

function formatCell(value, column) {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? 'Active' : 'Inactive';
  if (/date|created at|updated at|recorded at/i.test(column)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
    }
  }
  return String(value);
}

export default function ReportDownload({ title, reportId }) {
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [downloadMessage, setDownloadMessage] = useState('');
  const [hasViewed, setHasViewed] = useState(false);

  useEffect(() => {
    if (!hasViewed) { setResult(null); setLoading(false); return undefined; }
    let active = true;
    setLoading(true);
    setError('');
    reportService.preview(reportId, filters)
      .then((data) => { if (active) setResult(data); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || `${title} report could not be loaded.`);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reportId, title, filters, hasViewed]);

  function applyFilters(event) {
    event.preventDefault();
    setError('');
    setDownloadMessage('');
    setFilters({ ...draft });
    setHasViewed(true);
  }

  function clearFilters() {
    setDraft(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
    setHasViewed(false);
  }

  async function downloadReport(format = 'xlsx') {
    setDownloading(true);
    setError('');
    setDownloadMessage('');
    try {
      const report = await reportService.download(reportId, filters, format);
      downloadFile(report, `${reportId}-${new Date().toISOString().slice(0, 10)}.${format}`);
      setDownloadMessage('Filtered report downloaded as an Excel workbook.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || `${title} report could not be downloaded.`);
    } finally {
      setDownloading(false);
    }
  }

  const columns = result?.columns || [];
  const rows = result?.rows || [];
  const dateFilteringAvailable = result?.dateFilteringAvailable !== false;
  const locationFilteringAvailable = result?.locationFilteringAvailable === true;

  return (
    <div className="page-stack report-page">
      <PageHeader
        title={title}
        eyebrow="SDSC SHAR Â· REPORTS"
        description="Search current records, choose a date range and review the results before export."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Reports' }, { label: title }]}
      />
      {error && <ErrorState message={error} onRetry={() => setFilters({ ...filters })} />}
      {downloadMessage && <p className="form-success" role="status">{downloadMessage}</p>}

      <section className="panel report-filter-panel">
        <div className="panel__heading">
          <div><h2>Find report records</h2><p>Searches all displayed report fields and applies the date range to the reportâ€™s record date.</p></div>
          <span className="report-brand-mark">SDSC SHAR</span>
        </div>
        <form className="report-filters" onSubmit={applyFilters}>
          <label className="field report-search-field" htmlFor="reportSearch">
            <span>Search records</span>
            <span className="report-search-control"><Search size={17} aria-hidden="true" /><input id="reportSearch" type="search" value={draft.search} onChange={(event) => setDraft((current) => ({ ...current, search: event.target.value }))} placeholder="Search by code, name, description, statusâ€¦" maxLength={200} /></span>
          </label>
          {reportId === 'location-tags' && <label className="field" htmlFor="reportLocation"><span>Filter by location</span><input id="reportLocation" type="search" value={draft.location} onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))} placeholder="Enter location" maxLength={200} /></label>}
          <label className="field" htmlFor="reportFromDate">
            <span>From date</span>
            <input id="reportFromDate" type="date" value={draft.fromDate} max={draft.toDate || undefined} disabled={!dateFilteringAvailable} onChange={(event) => setDraft((current) => ({ ...current, fromDate: event.target.value }))} />
          </label>
          <label className="field" htmlFor="reportToDate">
            <span>To date</span>
            <input id="reportToDate" type="date" value={draft.toDate} min={draft.fromDate || undefined} disabled={!dateFilteringAvailable} onChange={(event) => setDraft((current) => ({ ...current, toDate: event.target.value }))} />
          </label>
          <div className="report-filter-actions">
            <button className="button button--primary" type="submit" disabled={loading}><SlidersHorizontal size={16} /> View</button>
            <button className="button button--outline" type="button" onClick={clearFilters} disabled={loading}>Clear</button>
          </div>
        </form>
        {result && !dateFilteringAvailable && <p className="report-filter-note">This is a current stock snapshot. Historical date filtering is not available for this report.</p>}
        {result && reportId === 'location-tags' && !locationFilteringAvailable && <p className="report-filter-note">Location filtering is unavailable for this report.</p>}
      </section>

      <section className="panel report-results-panel">
        <div className="panel__heading report-results-heading">
          <div><span className="report-results-eyebrow">SDSC SHAR</span><h2>{result?.title || title}</h2><p>{loading ? 'Loading current database recordsâ€¦' : `${result?.matchedRows ?? 0} of ${result?.totalRows ?? 0} record(s) match these filters.`}</p></div>
          <div className="report-export-actions"><button className="button button--outline" type="button" onClick={() => window.print()} disabled={loading || rows.length === 0}><Download size={16} /> Download PDF</button><button className="button button--primary" type="button" onClick={() => downloadReport('xlsx')} disabled={loading || downloading || rows.length === 0}><Download size={16} />{downloading ? 'Preparing…' : 'Download Excel'}</button></div>
        </div>
        {!hasViewed ? <EmptyState title="Select View to load this report" message="Choose search and date filters if needed, then select View to display current database records." /> : loading ? <Loading label={`Loading ${title.toLowerCase()} report…`} /> : error ? null : rows.length === 0 ? (
          <EmptyState title="Report is null" message="No records match this report and filter selection. There is no data to download." />
        ) : (
          <div className="table-scroll report-table-scroll"><table className="records-table report-table"><thead><tr>{columns.map((column) => <th className={/item|description/i.test(column) ? 'report-table__wide-column' : ''} key={column}>{column}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={`${rowIndex}:${String(row[0] ?? '')}`}>{columns.map((column, columnIndex) => <td className={/item|description/i.test(column) ? 'report-table__wide-column' : ''} key={`${column}:${columnIndex}`}>{formatCell(row[columnIndex], column)}</td>)}</tr>)}</tbody></table></div>
        )}
      </section>
    </div>
  );
}
