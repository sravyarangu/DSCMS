import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Search, Trash2 } from 'lucide-react';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { genericMasterService } from '../services/genericMasterService.js';

const EDIT_ROLES = new Set(['Administrative', 'Supervisor', 'Engineer', 'Approver']);
const DEFINITIONS = {
  'main-categories': { title: 'Item Main Category', codeLabel: 'Item main category code', code: 'categoryCode', fields: [
    { key: 'categoryCode', label: 'Item main category code', required: true }, { key: 'description', label: 'Description', required: true }, { key: 'userId', label: 'User ID' }, { key: 'stageId', label: 'Stage ID' }, { key: 'regStatus', label: 'Registration status' }, { key: 'regTime', label: 'Registration time', type: 'datetime-local' },
  ] },
  subcategories: { title: 'Item Subcategory', codeLabel: 'Item subcategory code', code: 'subcategoryCode', fields: [
    { key: 'mainCategory', label: 'Main category', type: 'main-category', required: true }, { key: 'subcategoryCode', label: 'Item subcategory code', required: true }, { key: 'name', label: 'Subcategory description', required: true }, { key: 'itemAdmin', label: 'Item admin' }, { key: 'userId', label: 'User ID' }, { key: 'stageId', label: 'Stage ID' }, { key: 'functionId', label: 'Function ID' }, { key: 'regStatus', label: 'Registration status' }, { key: 'regTime', label: 'Registration time', type: 'datetime-local' },
  ] },
  items: { title: 'Items', codeLabel: 'Item code', code: 'itemCode', fields: [
    { key: 'itemCode', label: 'Item code', required: true }, { key: 'description', label: 'Description', required: true }, { key: 'unitOfMeasure', label: 'Unit of measure', required: true }, { key: 'itemType', label: 'Item type', type: 'options', options: ['Asset', 'Consumable'], required: true }, { key: 'mainCategory', label: 'Main category', type: 'main-category' }, { key: 'subcategory', label: 'Subcategory', type: 'subcategory' }, { key: 'thresholdLevel', label: 'Threshold level', type: 'number' }, { key: 'userId', label: 'User ID' }, { key: 'stageId', label: 'Stage ID' }, { key: 'regStatus', label: 'Registration status' }, { key: 'regTime', label: 'Registration time', type: 'datetime-local' },
  ] },
  areas: { title: 'Area', codeLabel: 'Area code', code: 'areaCode', fields: [
    { key: 'areaCode', label: 'Area code', required: true }, { key: 'description', label: 'Area description', required: true }, { key: 'userId', label: 'User ID' }, { key: 'stageId', label: 'Stage ID' }, { key: 'regStatus', label: 'Registration status' }, { key: 'regTime', label: 'Registration time', type: 'datetime-local' },
  ] },
  systems: { title: 'System / Facility', codeLabel: 'System / facility code', code: 'systemCode', fields: [
    { key: 'systemCode', label: 'System / facility code', required: true }, { key: 'description', label: 'System description', required: true }, { key: 'stageId', label: 'Stage ID' }, { key: 'userId', label: 'User ID' }, { key: 'regStatus', label: 'Registration status' }, { key: 'regTime', label: 'Registration time', type: 'datetime-local' },
  ] },
  locations: { title: 'Location / Tag', codeLabel: 'Location / tag code', code: 'locationCode', fields: [
    { key: 'locationCode', label: 'Location / tag code', required: true }, { key: 'name', label: 'Location description', required: true }, { key: 'areaCode', label: 'Area code', required: true }, { key: 'systemCode', label: 'System code', required: true }, { key: 'section', label: 'Inventory section', type: 'options', options: ['Process', 'Instrumentation', 'Control System'], required: true }, { key: 'remarks', label: 'Remarks' }, { key: 'userId', label: 'User ID' }, { key: 'stageId', label: 'Stage ID' }, { key: 'regStatus', label: 'Registration status' }, { key: 'regTime', label: 'Registration time', type: 'datetime-local' },
  ] },
};
const fieldValue = (record, key) => {
  if (key === 'description' && record.categoryCode) return record.description || record.name;
  if (key === 'description' && record.systemCode) return record.description || record.name;
  return record[key];
};
const localDateValue = (value) => value ? new Date(value).toISOString().slice(0, 16) : '';

function DatabaseInfo() {
  const [info, setInfo] = useState(null); const [error, setError] = useState('');
  useEffect(() => { genericMasterService.databaseInfo().then(setInfo).catch((e) => setError(e.response?.data?.message || 'Database connection details could not be loaded.')); }, []);
  return <div className="page-stack"><PageHeader title="Database connection" eyebrow="GENERICS · DBA" description="Connection location for this DSCMS server. Credentials and connection strings are never shown." />{error && <ErrorState message={error} />}{info ? <section className="panel"><dl className="detail-list"><div><dt>Database host</dt><dd>{info.host || 'Not connected'}</dd></div><div><dt>Database name</dt><dd>{info.database || 'Unavailable'}</dd></div></dl></section> : !error && <Loading label="Reading database connection details…" />}</div>;
}

function GenericRecordsPage({ type }) {
  const definition = DEFINITIONS[type];
  const { user } = useAuth();
  const canEdit = EDIT_ROLES.has(user?.role);
  const [records, setRecords] = useState([]); const [categories, setCategories] = useState([]); const [subcategories, setSubcategories] = useState([]);
  const [searchDraft, setSearchDraft] = useState(''); const [search, setSearch] = useState(''); const [form, setForm] = useState({}); const [files, setFiles] = useState({});
  const [editing, setEditing] = useState(null); const [cell, setCell] = useState(null); const [cellValue, setCellValue] = useState('');
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState(''); const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [rows, main, subs] = await Promise.all([
        genericMasterService.list(type, search),
        type === 'subcategories' || type === 'items' ? genericMasterService.list('main-categories') : Promise.resolve([]),
        type === 'items' ? genericMasterService.list('subcategories') : Promise.resolve([]),
      ]);
      setRecords(rows); setCategories(main); setSubcategories(subs);
    } catch (e) { setError(e.response?.data?.message || `${definition.title} records could not be loaded.`); }
    finally { setLoading(false); }
  }, [definition.title, search, type]);
  useEffect(() => { load(); }, [load]);
  const fields = definition.fields;
  const visibleFields = useMemo(() => fields, [fields]);

  function reset() { setForm({}); setFiles({}); setEditing(null); setError(''); }
  function startEdit(record) { setEditing(record); setForm(Object.fromEntries(fields.map(({ key }) => [key, key === 'mainCategory' || key === 'subcategory' ? record[key]?._id || '' : key === 'description' ? fieldValue(record, key) || '' : key === 'regTime' ? localDateValue(record.regTime || record.createdAt) : record[key] ?? '']))); setFiles({}); setError(''); setMessage(''); }
  async function save(event) {
    event.preventDefault(); setSaving(true); setError(''); setMessage('');
    try { if (editing) await genericMasterService.update(type, editing._id, form, files); else await genericMasterService.create(type, form, files); reset(); await load(); setMessage(editing ? 'Record updated.' : 'Record saved.'); }
    catch (e) { setError(e.response?.data?.message || 'Record could not be saved.'); }
    finally { setSaving(false); }
  }
  async function saveCell(record, field, value) {
    setSaving(true); setError('');
    try { await genericMasterService.update(type, record._id, { [field.key]: value }); await load(); }
    catch (e) { setError(e.response?.data?.message || 'Cell value could not be updated.'); }
    finally { setSaving(false); setCell(null); }
  }
  async function remove(record) {
    if (!window.confirm(`Delete ${record[definition.code] || record.itemCode || record.name}?`)) return;
    setSaving(true); setError('');
    try { await genericMasterService.remove(type, record._id); await load(); setMessage('Record deleted.'); }
    catch (e) { setError(e.response?.data?.message || 'Record could not be deleted.'); }
    finally { setSaving(false); }
  }
  function display(record, field) {
    const value = fieldValue(record, field.key);
    if (field.key === 'mainCategory') return value?.categoryCode || value?.name || '—';
    if (field.key === 'subcategory') return value?.subcategoryCode || value?.name || '—';
    if (field.key === 'regTime' || field.key === 'createdAt') return value ? new Date(value).toLocaleString('en-IN') : '—';
    return value === undefined || value === null || value === '' ? '—' : String(value);
  }
  function choices(field) {
    if (field.type === 'main-category') return categories.map((record) => ({ value: record._id, label: `${record.categoryCode} · ${record.description || record.name}` }));
    if (field.type === 'subcategory') return subcategories.map((record) => ({ value: record._id, label: `${record.subcategoryCode} · ${record.name}` }));
    return (field.options || []).map((value) => ({ value, label: value }));
  }
  function input(field, value, onChange) {
    if (field.type === 'options' || field.type === 'main-category' || field.type === 'subcategory') return <select value={value || ''} required={field.required} onChange={onChange}><option value="">Select…</option>{choices(field).map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</select>;
    return <input type={field.type || 'text'} value={field.type === 'datetime-local' ? localDateValue(value) : value ?? ''} required={field.required} onChange={onChange} />;
  }
  if (!definition) return <div className="alert alert--error">This Generic master is not available.</div>;
  return <div className="page-stack">
    <PageHeader title={definition.title} eyebrow="GENERICS" description={`Search and retrieve ${definition.title.toLowerCase()} records. Select any editable table cell to update its value.`} />
    {error && <ErrorState message={error} onRetry={load} />}{message && <p className="form-success" role="status">{message}</p>}
    {canEdit && <section className="panel"><div className="panel__heading"><div><h2>{editing ? 'Update record' : `Add ${definition.title.toLowerCase()}`}</h2><p>Updates and deletes are available to Administrative, Supervisor, Engineer, and Approver roles.</p></div></div>
      <form className="form-grid" onSubmit={save}>{visibleFields.map((field) => <label className="field" key={field.key}>{field.label}{input(field, form[field.key], (event) => setForm((current) => ({ ...current, [field.key]: event.target.value })))} </label>)}
        {type === 'locations' && <><label className="field">Attachment (PDF, DOCX, or image)<input type="file" accept=".pdf,.docx,image/*" onChange={(e) => setFiles((current) => ({ ...current, attachment: e.target.files?.[0] }))} /></label><label className="field">Item image (JPEG, PNG, or WebP)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFiles((current) => ({ ...current, itemImage: e.target.files?.[0] }))} /></label></>}
        <div className="form-actions field--wide"><button className="button button--primary" disabled={saving} type="submit">{editing ? 'Save changes' : 'Save record'}</button>{editing && <button className="button button--outline" type="button" onClick={reset} disabled={saving}>Cancel</button>}</div>
      </form></section>}
    <section className="panel"><div className="panel__heading"><div><h2>{definition.title} records</h2><p>{records.length} record(s)</p></div></div>
      <form className="table-search" onSubmit={(event) => { event.preventDefault(); setSearch(searchDraft.trim()); }}><label htmlFor="genericSearch">Search by {definition.codeLabel.toLowerCase()} or description</label><input id="genericSearch" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} /><button className="button button--primary" type="submit"><Search size={16} /> Search / retrieve</button></form>
      {loading ? <Loading label={`Loading ${definition.title.toLowerCase()} records…`} /> : !records.length ? <p className="empty-state">No matching records.</p> : <div className="table-scroll"><table className="records-table"><thead><tr>{fields.map((field) => <th key={field.key}>{field.label}</th>)}{type === 'items' && <><th>Available stock</th><th>Reserved stock</th></>}{type === 'locations' && <><th>Document ID</th><th>Document name</th><th>Item image</th></>}{type === 'systems' && <th>Approval status</th>}{canEdit && <th>Actions</th>}</tr></thead><tbody>{records.map((record) => <tr key={record._id}>{fields.map((field) => <td key={field.key}>{cell?.recordId === record._id && cell.fieldKey === field.key ? <span className="generic-inline-editor">{input(field, cellValue, (event) => setCellValue(event.target.value))}<button type="button" className="button button--primary" disabled={saving} onClick={() => saveCell(record, field, field.type === 'datetime-local' && cellValue ? new Date(cellValue).toISOString() : cellValue)}>Save</button><button type="button" className="button button--outline" onClick={() => setCell(null)}>Cancel</button></span> : <button type="button" className="generic-cell" disabled={!canEdit} onClick={() => { setCell({ recordId: record._id, fieldKey: field.key }); const v = field.key === 'mainCategory' || field.key === 'subcategory' ? record[field.key]?._id || '' : field.key === 'regTime' ? localDateValue(record.regTime || record.createdAt) : fieldValue(record, field.key) ?? ''; setCellValue(String(v)); }}>{display(record, field)}</button>}</td>)}
        {type === 'items' && <><td>{record.availableStock ?? 0}</td><td>{record.reservedStock ?? 0}</td></>}
        {type === 'locations' && <><td>{record.attachment?.documentId || '—'}</td><td>{record.attachment?.filename ? <a href={genericMasterService.fileUrl(record._id, 'attachment')} target="_blank" rel="noreferrer"><Download size={14} /> {record.attachment.documentName || record.attachment.filename}</a> : '—'}</td><td>{record.itemImage?.filename ? <a href={genericMasterService.fileUrl(record._id, 'itemImage')} target="_blank" rel="noreferrer"><ExternalLink size={14} /> {record.itemImage.filename}</a> : '—'}</td></>}
        {type === 'systems' && <td>{record.approvalStatus || '—'}</td>}{canEdit && <td><button type="button" className="button button--outline" disabled={saving} onClick={() => startEdit(record)}>Edit</button> <button type="button" className="button button--outline" disabled={saving} onClick={() => remove(record)}><Trash2 size={15} /> Delete</button></td>}</tr>)}</tbody></table></div>}
    </section>
  </div>;
}

export default function GenericMasterPage({ type }) {
  return type === 'dba' ? <DatabaseInfo /> : <GenericRecordsPage type={type} />;
}
