import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { usePermission } from '../hooks/usePermission.js';
import { controlSystemInventoryService } from '../services/controlSystemInventoryService.js';

const EMPTY_FILTERS = { search: '', system: '', subsystem: '', location: '', custodian: '', healthCondition: '' };
const PAGE_SIZE = 50;

function normalizeValue(value) {
  return String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function isEngineerAssignedTo(engineer, systemName, subsystemName = '') {
  const systemKey = normalizeValue(systemName);
  const subsystemKey = normalizeValue(subsystemName);
  return Boolean(systemKey
    && engineer.assignedSystems?.some((system) => normalizeValue(system) === systemKey)
    && (!subsystemKey || !engineer.assignedSubSystems?.length
      || engineer.assignedSubSystems.some((subsystem) => normalizeValue(subsystem) === subsystemKey)));
}

function engineersForSystem(engineers, systemName, subsystemName) {
  return engineers.filter((engineer) => isEngineerAssignedTo(engineer, systemName, subsystemName));
}

function canEditHealthCondition(user, record, hasPermission) {
  if (!hasPermission) return false;
  if (user?.role === 'Administrative') return true;
  if (user?.role === 'Supervisor') {
    return normalizeValue(user.section || user.department) === 'control system';
  }
  return user?.role === 'Engineer' && isEngineerAssignedTo(user, record.system, record.subsystem);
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

export default function ControlSystemInventoryUpload({ view = 'all' }) {
  const { user } = useAuth();
  const canImport = ['Administrative', 'Supervisor'].includes(user?.role);
  const canManageMasters = user?.role === 'Administrative';
  const canViewHistory = canImport;
  const canUpdateHealthCondition = usePermission('inventory.condition.update');
  const [options, setOptions] = useState({ systems: [], subsystems: {}, locations: [], conditions: [], engineers: [] });
  const [templateOptions, setTemplateOptions] = useState({});
  const [variant, setVariant] = useState('standard');
  const [excludedHeaders, setExcludedHeaders] = useState([]);
  const [customHeaderDraft, setCustomHeaderDraft] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [defaultCustodianUserId, setDefaultCustodianUserId] = useState('');
  const [custodianOverrides, setCustodianOverrides] = useState({});
  const [assignmentsDirty, setAssignmentsDirty] = useState(false);
  const [history, setHistory] = useState([]);
  const [records, setRecords] = useState([]);
  const [filterDraft, setFilterDraft] = useState(EMPTY_FILTERS);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [savingConditionId, setSavingConditionId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      controlSystemInventoryService.getOptions(),
      controlSystemInventoryService.getRecords({ ...filters, page, limit: PAGE_SIZE }),
      canViewHistory ? controlSystemInventoryService.getHistory() : Promise.resolve([]),
    ])
      .then(([referenceOptions, inventoryData, imports]) => {
        if (!active) return;
        setOptions(referenceOptions);
        setTemplateOptions(referenceOptions.templates || {});
        setRecords(inventoryData.records);
        setTotal(inventoryData.total);
        setHistory(imports);
        setError('');
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Control Systems inventory could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [filters, page, canViewHistory, refreshKey]);

  async function downloadTemplate() {
    setWorking(true);
    setError('');
    try {
      const customHeaders = customHeaderDraft.split(/[\r\n,]+/).map((header) => header.trim()).filter(Boolean);
      const blob = await controlSystemInventoryService.downloadTemplate(variant, canManageMasters ? customHeaders : [], excludedHeaders);
      downloadFile(blob, `control-systems-inventory-${variant}.xlsx`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Excel template could not be downloaded.');
    } finally {
      setWorking(false);
    }
  }

  async function previewFile() {
    if (!file) {
      setError('Select an .xlsx file first.');
      return;
    }
    setWorking(true);
    setError('');
    setMessage('');
    try {
      setPreview(await controlSystemInventoryService.preview(file, {
        defaultCustodianUserId,
        custodianOverrides,
      }));
      setAssignmentsDirty(false);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'The Excel file could not be previewed.');
      if (requestError.response?.data?.data?.preview) setPreview(requestError.response.data.data.preview);
    } finally {
      setWorking(false);
    }
  }

  async function confirmImport() {
    if (!file || !preview?.canImport || assignmentsDirty) return;
    setWorking(true);
    setError('');
    setMessage('');
    try {
      const result = await controlSystemInventoryService.confirmImport(file, {
        defaultCustodianUserId,
        custodianOverrides,
      });
      setMessage(result.message);
      setFile(null);
      setPreview(null);
      setDefaultCustodianUserId('');
      setCustodianOverrides({});
      setAssignmentsDirty(false);
      setRefreshKey((current) => current + 1);
      setPage(1);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Inventory import failed.');
      if (requestError.response?.data?.data?.preview) setPreview(requestError.response.data.data.preview);
      setRefreshKey((current) => current + 1);
    } finally {
      setWorking(false);
    }
  }

  function applyFilters(event) {
    event.preventDefault();
    setFilters({ ...filterDraft });
    setPage(1);
  }

  function updateCustodianOverride(rowNumber, userId) {
    setCustodianOverrides((current) => {
      const next = { ...current };
      if (userId) next[rowNumber] = userId;
      else delete next[rowNumber];
      return next;
    });
    setAssignmentsDirty(true);
  }

  async function updateHealthCondition(record, healthConditionStatus) {
    setSavingConditionId(record._id);
    setError('');
    setMessage('');
    try {
      const result = await controlSystemInventoryService.updateHealthCondition(record._id, healthConditionStatus);
      setRecords((current) => current.map((entry) => (
        entry._id === record._id ? { ...entry, ...result.data.inventoryItem } : entry
      )));
      const notificationResult = result.data.notifications;
      setMessage(notificationResult
        ? `${result.message} In-app alerts sent to ${notificationResult.notified} user(s).${notificationResult.emailNotConfigured ? ` Email is not configured for ${notificationResult.emailNotConfigured} recipient(s).` : ''}${notificationResult.emailFailed ? ` Email failed for ${notificationResult.emailFailed} recipient(s).` : ''}`
        : result.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Health condition could not be updated.');
    } finally {
      setSavingConditionId('');
    }
  }

  const blankCustodianRows = preview?.rows.filter((row) => row.custodianWasBlank) || [];
  const defaultEngineers = options.engineers.filter((engineer) => (
    blankCustodianRows.length > 0 && blankCustodianRows.every((row) => (
      isEngineerAssignedTo(engineer, row.System, row['Sub system'])
    ))
  ));

  if (loading) return <Loading label="Loading Control Systems inventory…" />;

  return (
    <div className="page-stack">
      <PageHeader
        title={view === 'overview' ? 'Control Systems Inventory' : 'Import Inventory'}
        eyebrow="CONTROL SYSTEMS"
        description={view === 'overview' ? 'Search and review Control Systems inventory records.' : 'Download the approved workbook, validate the preview, and import records into MongoDB.'}
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Functions' }, { label: 'Control Systems' }, { label: 'Inventory Data Upload' }]}
        actions={view === 'import' ? <Link className="button button--outline" to="/functions/control-systems/inventory">Inventory Overview</Link> : null}
      />
      {error && <ErrorState message={error} onRetry={() => setRefreshKey((value) => value + 1)} />}
      {message && <p className="form-success" role="status">{message}</p>}

      {view === 'import' && !canImport && <section className="panel"><div className="panel__heading"><div><h2>Import access required</h2><p>Your role can review inventory, but cannot upload or import inventory workbooks.</p></div><Link className="button button--outline" to="/functions/control-systems/inventory">Open Inventory Overview</Link></div></section>}

      {view !== 'overview' && canImport && (
        <section className="panel">
          <div className="panel__heading"><div><h2>Upload Inventory Workbook</h2><p>Standard inventory headings stay fixed. Administrators can add optional headings for extra tracking; imports remain all-or-nothing.</p></div></div>
          <div className="form-grid">
            <label className="field">Template variant
              <select value={variant} onChange={(event) => { setVariant(event.target.value); setExcludedHeaders([]); }}>
                <option value="standard">Standard</option>
                <option value="sectionIII">Section III</option>
              </select>
            </label>
            {templateOptions[variant] && <fieldset className="field field--wide template-column-options"><legend>Standard template columns</legend><p className="field-hint">Uncheck optional columns you do not need. Required headings remain in the workbook so existing import validation and mapping stay intact.</p><div className="template-column-options__list">{templateOptions[variant].headers.map((header) => {
              const mandatory = templateOptions[variant].mandatoryHeaders.includes(header);
              return <label key={header}><input type="checkbox" checked={mandatory || !excludedHeaders.includes(header)} disabled={mandatory} onChange={(event) => setExcludedHeaders((current) => event.target.checked ? current.filter((value) => value !== header) : [...current, header])} />{header}{mandatory ? ' · required' : ''}</label>;
            })}</div></fieldset>}
            {canManageMasters && <label className="field field--wide">Administrator-defined optional headings
              <textarea rows={3} value={customHeaderDraft} onChange={(event) => setCustomHeaderDraft(event.target.value)} placeholder="Enter additional headings" aria-describedby="custom-inventory-heading-help" />
              <small id="custom-inventory-heading-help" className="field-hint">Enter one heading per line or separate headings with commas. Values are retained with each imported record. Use up to 9 unique headings that do not duplicate standard columns.</small>
            </label>}
            <div className="field"><span>Download Excel Template</span><button className="button button--outline" type="button" onClick={downloadTemplate} disabled={working}>Download template</button></div>
            <label className="field">Select Excel File<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => {
              setFile(event.target.files?.[0] || null);
              setPreview(null);
              setDefaultCustodianUserId('');
              setCustodianOverrides({});
              setAssignmentsDirty(false);
              setError('');
              setMessage('');
            }} /></label>
            <div className="form-actions field--wide">
              <button className="button button--primary" type="button" onClick={previewFile} disabled={working || !file}>{working ? 'Working…' : preview ? 'Revalidate preview' : 'Upload and preview'}</button>
              <button className="button button--outline" type="button" onClick={confirmImport} disabled={working || !preview?.canImport || assignmentsDirty}>Confirm Import</button>
              {file && <span className="field-hint">{file.name}</span>}
            </div>
          </div>
          {options.engineers.length === 0 && <p className="alert alert--error">No active Engineer accounts are available for Custodian assignment.{canManageMasters && <> <Link to="/generics/access-control">Manage Engineer accounts</Link></>}</p>}
        </section>
      )}

      {view !== 'overview' && preview && (
        <section className="panel">
          <div className="panel__heading">
            <div>
              <h2>Upload Preview</h2>
              <p>{preview.variant === 'sectionIII' ? 'Section III variant' : 'Standard variant'} · {preview.totalRows} data row(s)</p>
            </div>
          </div>
          <div className="detail-list">
            <div><dt>Total rows</dt><dd>{preview.totalRows}</dd></div>
            <div><dt>Valid rows</dt><dd>{preview.validRows}</dd></div>
            <div><dt>Rows with errors</dt><dd>{preview.invalidRows}</dd></div>
            <div><dt>Import readiness</dt><dd>{preview.duplicateImport ? `Already imported as ${preview.duplicateImport.importId}` : preview.canImport ? 'Ready to import' : 'Correct validation errors first'}</dd></div>
          </div>
          {preview.globalWarnings?.length > 0 && (
            <div className="page-stack" role="alert">
              {preview.globalWarnings.map((warning) => (
                <div className="alert alert--error" key={warning.code}>
                  <div><strong>Master configuration issue</strong><p>{warning.message}</p><p>Affected Excel rows: {warning.rows.join(', ')}</p></div>
                  {canManageMasters && (
                    <Link className="button button--outline" to={warning.managementPath}>
                      {warning.code === 'active-engineers-missing' ? 'Manage Engineer accounts' : 'Open master data'}
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}
          {blankCustodianRows.length > 0 && (
            <div className="form-grid">
              <label className="field">Default responsible Engineer for blank Custodian cells
                <select value={defaultCustodianUserId} onChange={(event) => {
                  setDefaultCustodianUserId(event.target.value);
                  setAssignmentsDirty(true);
                }}>
                  <option value="">Select an Engineer or assign each row</option>
                  {defaultEngineers.map((engineer) => (
                    <option key={engineer.userId} value={engineer.userId}>{engineer.userId} — {engineer.name}</option>
                  ))}
                </select>
                <span className="field-hint">Only active Engineers assigned to every affected System and Subsystem are listed. Row-level choices can override this default.</span>
                {blankCustodianRows.length > 0 && defaultEngineers.length === 0 && (
                  <span className="field-hint">No active Engineer is assigned to every affected System; use the row-level selectors where an eligible Engineer is available.</span>
                )}
              </label>
            </div>
          )}
          {assignmentsDirty && <p className="field-hint" role="status">Engineer assignments changed. Revalidate the preview before importing.</p>}
          {preview.errors.length > 0 && (
            <div className="alert alert--error" role="alert">
              <div><strong>Row-wise validation errors</strong><ul>{preview.errors.map((rowError) => <li key={rowError.rowNumber}>Row {rowError.rowNumber}: {rowError.messages.join(' ')}</li>)}</ul></div>
            </div>
          )}
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>Excel row</th>{preview.headers.map((header) => <th key={header}>{header}</th>)}<th>Validation</th></tr></thead>
              <tbody>{preview.rows.map((row) => (
                <tr key={row.rowNumber}>
                  <td>{row.rowNumber}</td>
                  {preview.headers.map((header) => (
                    <td key={header}>
                      {header === 'Custodian' && row.custodianWasBlank ? (
                        <select
                          aria-label={`Custodian Engineer for Excel row ${row.rowNumber}`}
                          value={custodianOverrides[row.rowNumber] || ''}
                          onChange={(event) => updateCustodianOverride(row.rowNumber, event.target.value)}
                        >
                          <option value="">Use default{defaultCustodianUserId ? ` (${defaultCustodianUserId})` : ' / select Engineer'}</option>
                          {engineersForSystem(options.engineers, row.System, row['Sub system']).map((engineer) => (
                            <option key={engineer.userId} value={engineer.userId}>{engineer.userId} — {engineer.name}</option>
                          ))}
                        </select>
                      ) : row[header]}
                      {header === 'Custodian' && row.custodianWasBlank && engineersForSystem(options.engineers, row.System, row['Sub system']).length === 0 && (
                        <span className="field-hint">No active Engineer is assigned to this System and Subsystem.</span>
                      )}
                    </td>
                  ))}
                  <td>
                    {row.errors.length > 0 && <ul>{row.errors.map((rowError) => <li key={rowError}>{rowError}</li>)}</ul>}
                    {row.globalIssues?.length > 0 && <span className="field-hint">Blocked by a global configuration warning above.</span>}
                    {row.errors.length === 0 && !row.globalIssues?.length && 'Valid'}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      {view !== 'overview' && canViewHistory && (
        <section className="panel">
          <div className="panel__heading"><div><h2>Import History</h2><p>Recorded upload attempts and outcomes.</p></div></div>
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>Import ID</th><th>Filename</th><th>Uploaded by</th><th>Uploaded at</th><th>Total</th><th>Imported</th><th>Failed</th><th>Attempts</th><th>Latest status</th></tr></thead>
              <tbody>{history.length ? history.map((entry) => (
                <tr key={entry._id}>
                  <td>{entry.importId}</td>
                  <td>{entry.originalFilename}</td>
                  <td>{entry.uploaderUserId} — {entry.uploaderName}</td>
                  <td>{new Date(entry.createdAt).toLocaleString()}</td>
                  <td>{entry.totalRows}</td>
                  <td>{entry.successfulRows}</td>
                  <td>{entry.failedRows}</td>
                  <td>{(entry.attempts || []).map((attempt) => `${attempt.attemptNumber}: ${attempt.status.replaceAll('_', ' ')}`).join(' → ')}</td>
                  <td><span className={`status-pill status-pill--${entry.status}`}>{entry.status.replaceAll('_', ' ')}</span></td>
                </tr>
              )) : <tr><td colSpan="9">No import history is available.</td></tr>}</tbody>
            </table>
          </div>
        </section>
      )}

      {view !== 'import' && <section className="panel">
        <div className="panel__heading"><div><h2>Imported Control Systems Inventory</h2><p>Inventory records are retrieved from MongoDB.</p></div></div>
        <form className="form-grid" onSubmit={applyFilters}>
          <label className="field">Search item, tag, serial, model, custodian or PO reference<input value={filterDraft.search} onChange={(event) => setFilterDraft({ ...filterDraft, search: event.target.value })} /></label>
          <label className="field">System<select value={filterDraft.system} onChange={(event) => setFilterDraft({ ...filterDraft, system: event.target.value })}><option value="">All systems</option>{options.systems.map((system) => <option key={system}>{system}</option>)}</select></label>
          <label className="field">Subsystem<select value={filterDraft.subsystem} onChange={(event) => setFilterDraft({ ...filterDraft, subsystem: event.target.value })}><option value="">All subsystems</option>{[...new Set(Object.values(options.subsystems).flat())].sort().map((subsystem) => <option key={subsystem}>{subsystem}</option>)}</select></label>
          <label className="field">Location<select value={filterDraft.location} onChange={(event) => setFilterDraft({ ...filterDraft, location: event.target.value })}><option value="">All locations</option>{options.locations.map((location) => <option key={location}>{location}</option>)}</select></label>
          <label className="field">Custodian<input value={filterDraft.custodian} onChange={(event) => setFilterDraft({ ...filterDraft, custodian: event.target.value })} /></label>
          <label className="field">Health condition<select value={filterDraft.healthCondition} onChange={(event) => setFilterDraft({ ...filterDraft, healthCondition: event.target.value })}><option value="">All health conditions</option>{options.conditions.map((condition) => <option key={condition}>{condition}</option>)}</select></label>
          <div className="form-actions field--wide"><button className="button button--primary" type="submit">Search inventory</button><button className="button button--outline" type="button" onClick={() => {
            setFilterDraft(EMPTY_FILTERS);
            setFilters(EMPTY_FILTERS);
            setPage(1);
          }}>Clear filters</button></div>
        </form>
        <div className="table-scroll">
          <table className="records-table">
          <thead><tr><th>S. No.</th><th>System</th><th>Sub system</th><th>Item</th><th>Inservice/Spare</th><th>Tag No</th><th>Location</th><th>Model</th><th>Sr. No</th><th>Make</th><th>Year of Mfg</th><th>Year of Installation</th><th>Service / Shelf Life</th><th>Custodian</th><th>PO Ref</th><th>Purchase date</th><th>Shelf-life end</th><th>Qty</th><th>Spares</th><th>Installed Qty</th><th>Spare QTY</th><th>Minimum Spare Qty</th><th>Health condition</th><th>Remarks</th><th>Description</th><th>Firmware Version</th><th>Serial No</th><th>Additional fields</th><th>Variant</th></tr></thead>
            <tbody>{records.length ? records.map((record) => (
              <tr key={record._id}>
              <td>{record.sNo || '—'}</td><td>{record.system}</td><td>{record.subsystem || '—'}</td><td>{record.itemName}</td><td>{record.serviceClassification || '—'}</td><td>{record.tagNumber || '—'}</td><td>{record.location || '—'}</td><td>{record.modelNumber || '—'}</td><td>{record.srNo || '—'}</td><td>{record.manufacturer || '—'}</td><td>{record.yearOfMfg || '—'}</td><td>{record.yearOfInstallation || '—'}</td><td>{record.serviceShelfLife || '—'}</td><td>{record.custodianName ? `${record.custodianUserId} — ${record.custodianName}` : record.custodian || '—'}</td><td>{record.poRef || '—'}</td><td>{record.purchaseDate ? new Date(record.purchaseDate).toLocaleDateString() : record.poRef ? 'No posted receipt' : '—'}</td><td>{record.shelfLifeEndDate ? new Date(record.shelfLifeEndDate).toLocaleDateString() : record.serviceShelfLife ? 'Not calculable' : '—'}</td><td>{record.qty ?? '—'}</td><td>{record.spares || '—'}</td><td>{record.installedQty ?? '—'}</td><td>{record.spareQty ?? '—'}</td><td>{record.minimumSpareQty ?? '—'}</td><td>{canEditHealthCondition(user, record, canUpdateHealthCondition) ? (
                <select
                  aria-label={`Health condition for ${record.itemName}`}
                  value={record.healthConditionStatus || ''}
                  disabled={savingConditionId === record._id}
                  onChange={(event) => updateHealthCondition(record, event.target.value)}
                >
                  <option value="" disabled>Not set</option>
                  {[...new Set([...options.conditions, 'Bad', record.healthConditionStatus].filter(Boolean))].map((condition) => (
                    <option key={condition} value={condition}>{condition}</option>
                  ))}
                </select>
              ) : record.healthConditionStatus || '—'}</td><td>{record.remarks || '—'}</td><td>{record.description || '—'}</td><td>{record.firmwareVersion || '—'}</td><td>{record.serialNumber || '—'}</td><td>{Object.entries(record.customFields || {}).filter(([, value]) => value !== "").map(([name, value]) => <div key={name}><strong>{name}:</strong> {value}</div>)}</td><td>{record.sectionVariant}</td>
              </tr>
          )) : <tr><td colSpan="29">No imported inventory records match these filters.</td></tr>}</tbody>
          </table>
        </div>
        <div className="form-actions">
          <span className="field-hint">Showing {records.length} of {total} record(s).</span>
          <button className="button button--outline" type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>Previous</button>
          <button className="button button--outline" type="button" onClick={() => setPage((current) => current + 1)} disabled={page * PAGE_SIZE >= total}>Next</button>
        </div>
      </section>}
    </div>
  );
}
