import { useEffect, useRef, useState } from 'react';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { masterDataService } from '../services/masterDataService.js';

const PAGE_SIZE = 25;
const EMPTY_FORM = { countryName: '', code: '', name: '', symbol: '' };
const EMPTY_FILTERS = { search: '', approvalStatus: '', isActive: '' };
const CSV_HEADERS = ['Country Name', 'ISO 4217 Currency Code', 'Currency Name', 'Currency Symbol'];

function errorMessage(error, fallback) {
  return error.response?.data?.message || fallback;
}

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

function approvalStatus(record) {
  return record.approvalStatus || 'pending';
}

function csvField(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function createEditedCsvFile(records, filename) {
  const lines = [
    CSV_HEADERS.join(','),
    ...records.map(({ record }) => [
      record.countryName,
      record.code,
      record.name,
      record.symbol,
    ].map(csvField).join(',')),
  ];
  return new File([`\uFEFF${lines.join('\r\n')}\r\n`], filename, { type: 'text/csv' });
}

export default function CurrencyMasters() {
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [filterDraft, setFilterDraft] = useState(EMPTY_FILTERS);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState(null);
  const [file, setFile] = useState(null);
  const fileInput = useRef(null);
  const [previewRecords, setPreviewRecords] = useState([]);
  const [previewDirty, setPreviewDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!filters.search.trim()) {
      setRecords([]);
      setTotal(0);
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    masterDataService.listCurrencies({ ...filters, page, limit: PAGE_SIZE })
      .then((result) => {
        if (!active) return;
        setRecords(result.currencies);
        setTotal(result.total);
        setError('');
      })
      .catch((requestError) => {
        if (active) setError(errorMessage(requestError, 'Currency master records could not be loaded.'));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, page, refreshKey]);

  function resetForm() {
    setEditing(null);
    setForm(EMPTY_FORM);
  }

  function editRecord(record) {
    setEditing(record);
    setForm({
      countryName: record.countryName || '',
      code: record.code || '',
      name: record.name || '',
      symbol: record.symbol || '',
    });
    setError('');
    setMessage('');
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      if (editing) await masterDataService.updateCurrency(editing._id, form);
      else await masterDataService.createCurrency(form);
      resetForm();
      setRefreshKey((current) => current + 1);
      setMessage(editing
        ? 'Currency master saved. Changed currency details require approval.'
        : 'Currency record added and is pending approval.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Currency record could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(record, changes) {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await masterDataService.updateCurrency(record._id, changes);
      setRefreshKey((current) => current + 1);
      setMessage(`${record.countryName || record.code} ${changes.isActive ? 'activated' : 'deactivated'}.`);
    } catch (requestError) {
      setError(errorMessage(requestError, 'Currency status could not be updated.'));
    } finally {
      setSaving(false);
    }
  }

  async function approve(record) {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await masterDataService.approveCurrency(record._id);
      setRefreshKey((current) => current + 1);
      setMessage(`${record.countryName} — ${record.code} approved.`);
    } catch (requestError) {
      setError(errorMessage(requestError, 'Currency record could not be approved.'));
    } finally {
      setSaving(false);
    }
  }

  async function downloadTemplate() {
    setError('');
    try {
      downloadFile(await masterDataService.downloadCurrencyImportTemplate(), 'country-currency-template.xlsx');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Currency import template could not be downloaded.'));
    }
  }

  async function previewFile() {
    if (!file) {
      setError('Select a Currency CSV file to preview.');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const previewFileToSend = previewRecords.length
        ? createEditedCsvFile(previewRecords, 'edited-currency-import.csv')
        : file;
      const recordsPreview = await masterDataService.previewCurrencyImport(previewFileToSend);
      setPreviewRecords(recordsPreview);
      setPreviewDirty(false);
      if (!recordsPreview.length) setMessage('The CSV contains no data rows to preview.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Currency file could not be previewed.'));
    } finally {
      setSaving(false);
    }
  }

  function updatePreviewRecord(rowNumber, field, value) {
    setPreviewRecords((current) => current.map((row) => (
      row.rowNumber === rowNumber
        ? { ...row, record: { ...row.record, [field]: value } }
        : row
    )));
    setPreviewDirty(true);
  }

  function removePreviewRecord(rowNumber) {
    setPreviewRecords((current) => current.filter((row) => row.rowNumber !== rowNumber));
    setPreviewDirty(true);
  }

  async function importFile(event) {
    event.preventDefault();
    if (!previewRecords.length || previewDirty) {
      setError('Preview the CSV and revalidate any changes before importing.');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const editedFile = createEditedCsvFile(previewRecords, 'edited-currency-import.csv');
      const result = await masterDataService.importCurrencies(editedFile);
      setFile(null);
      setPreviewRecords([]);
      setPreviewDirty(false);
      if (fileInput.current) fileInput.current.value = '';
      setFilterDraft(EMPTY_FILTERS);
      setFilters(EMPTY_FILTERS);
      setPage(1);
      setMessage(`${result.message} ${result.data.skippedExisting} existing combination(s) skipped.`);
    } catch (requestError) {
      const rowErrors = requestError.response?.data?.data?.errors || [];
      const rowMessages = rowErrors.slice(0, 20).map(({ rowNumber, message: rowMessage }) => `Row ${rowNumber}: ${rowMessage}`);
      if (rowErrors.length) {
        const errorsByRow = new Map(rowErrors.map(({ rowNumber, message: rowMessage }) => [rowNumber, rowMessage]));
        setPreviewRecords((current) => current.map((row) => (
          errorsByRow.has(row.rowNumber)
            ? { ...row, errors: [errorsByRow.get(row.rowNumber)], exists: false }
            : row
        )));
        setPreviewDirty(true);
      }
      setError([
        errorMessage(requestError, 'Currency file could not be imported.'),
        ...rowMessages,
        ...(rowErrors.length > 20 ? [`${rowErrors.length - 20} additional row error(s) omitted.`] : []),
      ].join(' '));
    } finally {
      setSaving(false);
    }
  }

  function applyFilters(event) {
    event.preventDefault();
    if (!filterDraft.search.trim()) {
      setError('Enter a search term to view currency records.');
      setRecords([]);
      setTotal(0);
      return;
    }
    setError('');
    setFilters({ ...filterDraft });
    setPage(1);
  }

  async function deleteRecord(record) {
    if (!window.confirm(`Delete ${record.countryName || 'legacy'} — ${record.code}? This cannot be undone.`)) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const result = await masterDataService.deleteCurrency(record._id);
      setRefreshKey((current) => current + 1);
      setMessage(result.message);
    } catch (requestError) {
      setError(errorMessage(requestError, 'Currency record could not be deleted.'));
    } finally {
      setSaving(false);
    }
  }

  if (loading && !records.length) return <Loading label="Loading Country and Currency masters…" />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Country & Currency Master"
        eyebrow="ADMINISTRATION"
        description="Manage ISO 4217 country-currency records. Only active, approved records are offered for new Purchase Orders."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Generics' }, { label: 'Country & Currency Master' }]}
      />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}

      <section className="panel">
        <div className="panel__heading">
          <div><h2>{editing ? 'Edit Country & Currency' : 'Add Country & Currency'}</h2><p>New records and changes to country, code, name, or symbol remain pending until approved.</p></div>
        </div>
        <form className="form-grid" onSubmit={save}>
          <label className="field">Country Name
            <input value={form.countryName} onChange={(event) => setForm({ ...form, countryName: event.target.value })} maxLength="120" required disabled={saving} />
          </label>
          <label className="field">ISO 4217 Currency Code
            <input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} maxLength="3" pattern="[A-Za-z]{3}" required disabled={saving} />
          </label>
          <label className="field">Currency Name
            <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength="120" required disabled={saving} />
          </label>
          <label className="field">Currency Symbol
            <input value={form.symbol} onChange={(event) => setForm({ ...form, symbol: event.target.value })} maxLength="32" required disabled={saving} />
          </label>
          <div className="form-actions field--wide">
            <button className="button button--primary" type="submit" disabled={saving}>{editing ? 'Save changes' : 'Add currency'}</button>
            {editing && <button className="button button--outline" type="button" onClick={resetForm} disabled={saving}>Cancel edit</button>}
          </div>
        </form>
      </section>

      <section className="panel">
          <div className="panel__heading">
          <div><h2>Import Country-Currency Records</h2><p>Workbook rows are inserted as pending and must be approved before use. Shared currencies may use the same ISO code for multiple countries.</p></div>
          <button className="button button--outline" type="button" onClick={downloadTemplate} disabled={saving}>Download Excel template</button>
        </div>
        <div className="form-actions">
          <label className="field">Country-currency workbook or CSV
            <input ref={fileInput} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={(event) => {
              setFile(event.target.files?.[0] || null);
              setPreviewRecords([]);
              setPreviewDirty(false);
              setError('');
              setMessage('');
            }} disabled={saving} />
          </label>
          <button className="button button--outline" type="button" onClick={previewFile} disabled={saving || !file}>{saving ? 'Working…' : previewRecords.length ? 'Preview again' : 'Preview CSV'}</button>
        </div>
        <p className="field-hint">Required columns: Country Name, ISO 4217 Currency Code, Currency Name, Currency Symbol. Excel (.xlsx) and existing CSV imports are accepted. Existing country-code combinations are skipped; invalid rows prevent the import.</p>
        {previewRecords.length > 0 && (
          <div className="page-stack">
            <div className="panel__heading"><div><h3>Import Preview</h3><p>{previewRecords.length} row(s). Edit values or remove rows, then revalidate before uploading.</p></div></div>
            {previewDirty && <p className="field-hint" role="status">Preview values changed. Revalidate before importing.</p>}
            <div className="table-scroll">
              <table className="records-table">
                <thead><tr><th>CSV row</th><th>Country Name</th><th>ISO 4217 Code</th><th>Currency Name</th><th>Symbol</th><th>Validation</th><th>Action</th></tr></thead>
                <tbody>{previewRecords.map((row) => (
                  <tr key={row.rowNumber}>
                    <td>{row.rowNumber}</td>
                    <td><input aria-label={`Country name, CSV row ${row.rowNumber}`} value={row.record.countryName} onChange={(event) => updatePreviewRecord(row.rowNumber, 'countryName', event.target.value)} maxLength="120" /></td>
                    <td><input aria-label={`ISO code, CSV row ${row.rowNumber}`} value={row.record.code} onChange={(event) => updatePreviewRecord(row.rowNumber, 'code', event.target.value.toUpperCase())} maxLength="3" /></td>
                    <td><input aria-label={`Currency name, CSV row ${row.rowNumber}`} value={row.record.name} onChange={(event) => updatePreviewRecord(row.rowNumber, 'name', event.target.value)} maxLength="120" /></td>
                    <td><input aria-label={`Currency symbol, CSV row ${row.rowNumber}`} value={row.record.symbol} onChange={(event) => updatePreviewRecord(row.rowNumber, 'symbol', event.target.value)} maxLength="32" /></td>
                    <td>{row.errors.length
                      ? row.errors.map((entry) => <span className="field-hint" key={entry}>{entry}</span>)
                      : 'Ready — will be created pending approval'}</td>
                    <td><button className="button button--outline" type="button" onClick={() => removePreviewRecord(row.rowNumber)} disabled={saving}>Remove row</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="form-actions">
              <button className="button button--outline" type="button" onClick={previewFile} disabled={saving || previewRecords.length === 0 || !previewDirty}>Revalidate preview</button>
              <button className="button button--primary" type="button" onClick={importFile} disabled={saving || previewDirty || previewRecords.some((row) => row.errors.length > 0 && !row.exists)}>{saving ? 'Uploading…' : 'Upload records'}</button>
              <button className="button button--quiet" type="button" onClick={() => {
                setFile(null);
                setPreviewRecords([]);
                setPreviewDirty(false);
                if (fileInput.current) fileInput.current.value = '';
              }} disabled={saving}>Cancel import</button>
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel__heading"><div><h2>Currency Records</h2><p>Search, filter, approve, and activate/deactivate country-currency combinations.</p></div></div>
        <form className="form-grid" onSubmit={applyFilters}>
          <label className="field">Search country, code, currency name or symbol
            <input value={filterDraft.search} onChange={(event) => setFilterDraft({ ...filterDraft, search: event.target.value })} maxLength="120" />
          </label>
          <div className="form-actions field--wide">
            <button className="button button--primary" type="submit">Search</button>
            <button className="button button--outline" type="button" onClick={() => {
              setFilterDraft(EMPTY_FILTERS);
              setFilters(EMPTY_FILTERS);
              setPage(1);
              setRecords([]);
              setTotal(0);
              setError('');
            }}>Clear search</button>
          </div>
          {filters.search.trim() && <>
            <label className="field">Approval status
              <select value={filterDraft.approvalStatus} onChange={(event) => setFilterDraft({ ...filterDraft, approvalStatus: event.target.value })}>
                <option value="">All approval statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
              </select>
            </label>
            <label className="field">Active status
              <select value={filterDraft.isActive} onChange={(event) => setFilterDraft({ ...filterDraft, isActive: event.target.value })}>
                <option value="">All records</option><option value="true">Active</option><option value="false">Inactive</option>
              </select>
            </label>
            <div className="form-actions field--wide"><button className="button button--outline" type="submit">Apply filters</button></div>
          </>}
        </form>
        {!filters.search.trim() ? <p className="field-hint">Search for a country, currency code, name, or symbol to view records.</p> : <div className="table-scroll">
          <table className="records-table">
            <thead><tr><th>Country</th><th>Code</th><th>Currency Name</th><th>Symbol</th><th>Approval</th><th>Active</th><th>Approved by</th><th>Actions</th></tr></thead>
            <tbody>{records.length ? records.map((record) => (
              <tr key={record._id}>
                <td>{record.countryName || 'Legacy record — country not set'}</td>
                <td>{record.code}</td>
                <td>{record.name}</td>
                <td>{record.symbol || '—'}</td>
                <td><span className={`status-pill status-pill--${approvalStatus(record)}`}>{approvalStatus(record)}</span></td>
                <td>{record.isActive ? 'Active' : 'Inactive'}</td>
                <td>{record.approvedBy?.name || '—'}</td>
                <td><div className="form-actions">
                  <button className="button button--outline" type="button" onClick={() => editRecord(record)} disabled={saving}>Edit</button>
                  {approvalStatus(record) !== 'approved' && record.isActive && (
                    <button className="button button--primary" type="button" onClick={() => approve(record)} disabled={saving}>Approve</button>
                  )}
                  <button className="button button--outline" type="button" onClick={() => updateStatus(record, { isActive: !record.isActive })} disabled={saving}>
                    {record.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button className="button button--outline" type="button" onClick={() => deleteRecord(record)} disabled={saving}>Delete</button>
                </div></td>
              </tr>
            )) : <tr><td colSpan="8">No currency records match these filters.</td></tr>}</tbody>
          </table>
        </div>}
        {filters.search.trim() && <div className="form-actions">
          <span className="field-hint">Showing {records.length} of {total} record(s).</span>
          <button className="button button--outline" type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || loading}>Previous</button>
          <button className="button button--outline" type="button" onClick={() => setPage((current) => current + 1)} disabled={page * PAGE_SIZE >= total || loading}>Next</button>
        </div>}
      </section>
    </div>
  );
}
