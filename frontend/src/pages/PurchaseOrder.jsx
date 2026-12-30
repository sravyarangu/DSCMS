import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import SearchableSelect from '../components/common/SearchableSelect.jsx';
import { usePermission } from '../hooks/usePermission.js';
import { purchaseOrderService } from '../services/purchaseOrderService.js';

const EMPTY_FORM = {
  poNumber: '',
  itemDescription: '',
  vendorId: '',
  currencyId: '',
  indenterId: '',
  status: 'Active',
  poDate: '',
  procurementMode: 'Local',
  poAmountTot: '',
  poAmountFe: '',
  deliveryDate: '',
};

function toDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
}

function getErrorMessage(error) {
  return error.response?.data?.message || 'The purchase order operation could not be completed.';
}

export default function PurchaseOrder() {
  const navigate = useNavigate();
  const canCreate = usePermission('purchaseOrder.create');
  const canEdit = usePermission('purchaseOrder.edit');
  const canDelete = usePermission('purchaseOrder.delete');
  const fileInput = useRef(null);
  const [options, setOptions] = useState({ vendors: [], currencies: [], indenters: [] });
  const [records, setRecords] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedId, setSelectedId] = useState('');
  const [legacyCurrency, setLegacyCurrency] = useState(null);
  const [attachment, setAttachment] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canModify = selectedId ? canEdit : canCreate;

  async function loadRecords(query = search) {
    const purchaseOrders = await purchaseOrderService.list(query);
    setRecords(purchaseOrders);
  }

  useEffect(() => {
    let active = true;
    Promise.all([purchaseOrderService.getOptions(), purchaseOrderService.list()])
      .then(([purchaseOrderOptions, purchaseOrders]) => {
        if (!active) return;
        setOptions(purchaseOrderOptions);
        setRecords(purchaseOrders);
      })
      .catch((requestError) => { if (active) setError(getErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function clearForm(clearSearch = false) {
    setForm(EMPTY_FORM);
    setSelectedId('');
    setLegacyCurrency(null);
    setAttachment(null);
    setError('');
    setMessage('');
    if (fileInput.current) fileInput.current.value = '';
    if (clearSearch) {
      setSearch('');
      loadRecords('').catch((requestError) => setError(getErrorMessage(requestError)));
    }
  }

  function makeFormData() {
    const formData = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) formData.append(key, value);
    });
    if (attachment) formData.append('attachment', attachment);
    return formData;
  }

  function validateForm() {
    const requiredFields = [
      ['poNumber', 'PO Number'],
      ['itemDescription', 'PO Item Description'],
      ['vendorId', 'Vendor Code'],
      ['currencyId', 'Currency Code'],
      ['indenterId', 'Indenter'],
      ['poDate', 'PO Date'],
      ['deliveryDate', 'Delivery Date'],
      [form.procurementMode === 'Local' ? 'poAmountTot' : 'poAmountFe', form.procurementMode === 'Local' ? 'PO Amount (TOT)' : 'PO Amount (FE)'],
    ];
    const missing = requiredFields.find(([field]) => !String(form[field]).trim());
    if (missing) {
      setError(`${missing[1]} is required.`);
      return false;
    }
    return true;
  }

  async function handleSave(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!validateForm()) return;
    setSaving(true);
    try {
      const saved = await purchaseOrderService.create(makeFormData());
      setSelectedId(saved._id);
      setFormFromRecord(saved);
      setAttachment(null);
      if (fileInput.current) fileInput.current.value = '';
      await loadRecords();
      setMessage('Purchase order saved.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate() {
    setError('');
    setMessage('');
    if (!selectedId) return setError('Select a purchase order from the table before updating.');
    if (!validateForm()) return;
    setSaving(true);
    try {
      const saved = await purchaseOrderService.update(selectedId, makeFormData());
      setFormFromRecord(saved);
      setAttachment(null);
      if (fileInput.current) fileInput.current.value = '';
      await loadRecords();
      setMessage('Purchase order updated.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selectedId) return setError('Select a purchase order from the table before deleting.');
    if (!window.confirm(`Delete purchase order ${form.poNumber}?`)) return;
    setError('');
    setMessage('');
    setSaving(true);
    try {
      await purchaseOrderService.remove(selectedId);
      clearForm();
      await loadRecords();
      setMessage('Purchase order deleted.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  function setFormFromRecord(record) {
    const currencyId = record.currency?._id || '';
    const currencyIsSelectable = options.currencies.some(({ id }) => id === currencyId);
    setLegacyCurrency(!currencyIsSelectable && record.currency?._id ? {
      id: currencyId,
      countryName: record.currency.countryName || '',
      code: record.currency.code || '',
      name: record.currency.name || '',
    } : null);
    setForm({
      poNumber: record.poNumber || '',
      itemDescription: record.itemDescription || '',
      vendorId: record.vendor?._id || '',
      currencyId,
      indenterId: record.indenter?._id || '',
      status: record.status || 'Active',
      poDate: toDateInput(record.poDate),
      procurementMode: record.procurementMode,
      poAmountTot: record.poAmountTot ?? '',
      poAmountFe: record.poAmountFe ?? '',
      deliveryDate: toDateInput(record.deliveryDate),
    });
  }

  async function handleSearch(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loadRecords(search);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  function selectRecord(record) {
    setSelectedId(record._id);
    setFormFromRecord(record);
    setAttachment(null);
    setError('');
    setMessage('');
    if (fileInput.current) fileInput.current.value = '';
  }

  async function handleAttachment(record, download) {
    const preview = download ? null : window.open('', '_blank');
    if (preview) preview.opener = null;
    try {
      const blob = await purchaseOrderService.getAttachment(record._id, download);
      const url = URL.createObjectURL(blob);
      if (download) {
        const link = document.createElement('a');
        link.href = url;
        link.download = record.attachment.filename;
        link.click();
      } else if (preview) {
        preview.location.href = url;
      } else {
        setError('Allow pop-ups to view the attachment, or use Download.');
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (requestError) {
      if (preview) preview.close();
      setError(getErrorMessage(requestError));
    }
  }

  const noMasterRecords = !loading && (!options.vendors.length || !options.currencies.length || !options.indenters.length);
  const currencyOptions = [
    ...options.currencies,
    ...(selectedId && legacyCurrency ? [legacyCurrency] : []),
  ];

  if (loading && !records.length) return <Loading label="Loading purchase orders…" />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Purchase Order"
        eyebrow="FUNCTIONS"
        description="Create, search and maintain purchase order records."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Functions' }, { label: 'Purchase Order' }]}
      />

      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}
      {noMasterRecords && (
        <div className="alert alert--info" role="status">
          Vendor, currency or indenter master records are not configured. Configure those database records before saving a purchase order.
        </div>
      )}

      <section className="panel">
        <div className="panel__heading">
          <div><h2>Purchase Order Details</h2><p>Fields marked as required must be supplied before saving.</p></div>
        </div>
        <form className="form-grid" onSubmit={handleSave}>
          <div className="field">
            <label htmlFor="poNumber">PO Number <span aria-hidden="true">*</span></label>
            <input id="poNumber" value={form.poNumber} onChange={(event) => updateForm('poNumber', event.target.value)} maxLength={100} disabled={!canModify} required />
          </div>
          <div className="field field--wide">
            <label htmlFor="itemDescription">PO Item Description <span aria-hidden="true">*</span></label>
            <textarea id="itemDescription" rows="2" value={form.itemDescription} onChange={(event) => updateForm('itemDescription', event.target.value)} maxLength={2000} disabled={!canModify} required />
          </div>
          <div className="field">
            <label htmlFor="vendorId">Vendor Code <span aria-hidden="true">*</span></label>
            <SearchableSelect id="vendorId" value={form.vendorId} options={options.vendors.map((vendor) => ({ id: vendor.id, label: `${vendor.vendorCode} — ${vendor.vendorName}` }))} onChange={(value) => updateForm('vendorId', value)} placeholder="Search vendor code or name" disabled={!canModify || !options.vendors.length} required />
          </div>
          <div className="field">
            <label htmlFor="currencyId">Currency Code <span aria-hidden="true">*</span></label>
            <SearchableSelect id="currencyId" value={form.currencyId} options={currencyOptions.map((currency) => ({
              id: currency.id,
              label: currency.countryName
                ? `${currency.countryName} - ${currency.code} (${currency.name})`
                : `${currency.code} — ${currency.name}${selectedId && currency.id === legacyCurrency?.id ? ' (existing Purchase Order)' : ''}`,
            }))} onChange={(value) => updateForm('currencyId', value)} placeholder="Search country, currency code or name" disabled={!canModify || !currencyOptions.length} required />
          </div>
          <div className="field">
            <label htmlFor="indenterId">Indenter <span aria-hidden="true">*</span></label>
            <SearchableSelect id="indenterId" value={form.indenterId} options={options.indenters.map((indenter) => ({ id: indenter.id, label: `${indenter.userId} — ${indenter.name}` }))} onChange={(value) => updateForm('indenterId', value)} placeholder="Search indenter by user ID or name" disabled={!canModify || !options.indenters.length} required />
          </div>
          <div className="field">
            <label htmlFor="status">Status Code <span aria-hidden="true">*</span></label>
            <select id="status" value={form.status} onChange={(event) => updateForm('status', event.target.value)} disabled={!canModify} required>
              <option value="Active">Active</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="poDate">PO Date <span aria-hidden="true">*</span></label>
            <input id="poDate" type="date" value={form.poDate} onChange={(event) => updateForm('poDate', event.target.value)} disabled={!canModify} required />
          </div>
          <div className="field">
            <label htmlFor="procurementMode">Local / FE <span aria-hidden="true">*</span></label>
            <select id="procurementMode" value={form.procurementMode} onChange={(event) => {
              updateForm('procurementMode', event.target.value);
              updateForm(event.target.value === 'Local' ? 'poAmountFe' : 'poAmountTot', '');
            }} disabled={!canModify} required>
              <option value="Local">Local</option>
              <option value="FE">FE</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="poAmountTot">PO Amount (TOT) {form.procurementMode === 'Local' && <span aria-hidden="true">*</span>}</label>
            <input id="poAmountTot" type="number" min="0" step="0.01" value={form.poAmountTot} onChange={(event) => updateForm('poAmountTot', event.target.value)} disabled={!canModify || form.procurementMode !== 'Local'} required={form.procurementMode === 'Local'} />
          </div>
          <div className="field">
            <label htmlFor="poAmountFe">PO Amount (FE) {form.procurementMode === 'FE' && <span aria-hidden="true">*</span>}</label>
            <input id="poAmountFe" type="number" min="0" step="0.01" value={form.poAmountFe} onChange={(event) => updateForm('poAmountFe', event.target.value)} disabled={!canModify || form.procurementMode !== 'FE'} required={form.procurementMode === 'FE'} />
          </div>
          <div className="field">
            <label htmlFor="deliveryDate">Delivery Date <span aria-hidden="true">*</span></label>
            <input id="deliveryDate" type="date" value={form.deliveryDate} onChange={(event) => updateForm('deliveryDate', event.target.value)} disabled={!canModify} required />
          </div>
          <div className="field field--wide">
            <label htmlFor="attachment">Attachment (PDF or DOCX, up to 10 MB)</label>
            <input ref={fileInput} id="attachment" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => setAttachment(event.target.files?.[0] || null)} disabled={!canModify} />
          </div>
          <div className="form-actions field--wide">
            {canCreate && <button className="button button--primary" type="submit" disabled={saving || noMasterRecords || Boolean(selectedId)}>Save</button>}
            {canEdit && <button className="button button--outline" type="button" onClick={handleUpdate} disabled={saving || !selectedId}>Update</button>}
            {canDelete && <button className="button button--outline" type="button" onClick={handleDelete} disabled={saving || !selectedId}>Delete</button>}
            <button className="button button--outline" type="button" onClick={() => clearForm(true)} disabled={saving}>Clear</button>
            <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel__heading">
          <div><h2>Purchase Orders</h2><p>Select a record to view or update its stored details.</p></div>
        </div>
        <form className="table-search" onSubmit={handleSearch}>
          <label htmlFor="poSearch">Search by PO Number or description</label>
          <input id="poSearch" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button className="button button--outline" type="submit" disabled={loading}>Search</button>
        </form>
        {loading ? <Loading label="Searching purchase orders…" /> : records.length === 0 ? (
          <EmptyState title="No purchase orders found" message="Saved purchase orders will appear here. No sample records are created." />
        ) : (
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>PO Number</th><th>PO Item Description</th><th>Vendor</th><th>Currency</th><th>Indenter</th><th>PO Date</th><th>Delivery Date</th><th>Amount</th><th>Status</th><th>Attachment</th><th>Actions</th></tr></thead>
              <tbody>
                {records.map((record) => {
                  const amount = record.procurementMode === 'Local' ? record.poAmountTot : record.poAmountFe;
                  return (
                    <tr key={record._id} className={selectedId === record._id ? 'is-selected' : ''}>
                      <td>{record.poNumber}</td>
                      <td className="records-table__description">{record.itemDescription}</td>
                      <td>{record.vendor?.vendorCode} — {record.vendor?.vendorName}</td>
                      <td>{record.currency?.countryName
                        ? `${record.currency.countryName} - ${record.currency.code} (${record.currency.name})`
                        : record.currency?.code
                          ? `${record.currency.code} — ${record.currency.name || 'Legacy currency'}`
                          : '—'}</td>
                      <td>{record.indenter?.userId} — {record.indenter?.name}</td>
                      <td>{formatDate(record.poDate)}</td>
                      <td>{formatDate(record.deliveryDate)}</td>
                      <td>{record.currency?.code} {Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td><span className={`status-pill status-pill--${record.status.toLowerCase()}`}>{record.status}</span></td>
                      <td>{record.attachment ? <div className="attachment-actions">
                        <button className="link-button" type="button" onClick={() => handleAttachment(record, false)}>View</button>
                        <button className="link-button" type="button" onClick={() => handleAttachment(record, true)}>Download</button>
                      </div> : '—'}</td>
                      <td><button className="button button--quiet" type="button" onClick={() => selectRecord(record)} aria-label={`Select purchase order ${record.poNumber}`}>Select</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
