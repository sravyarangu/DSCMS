import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { usePermission } from '../hooks/usePermission.js';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import SearchableSelect from '../components/common/SearchableSelect.jsx';
import { receiptService } from '../services/receiptService.js';

const EMPTY_FORM = {
  receiptDate: '',
  purchaseOrderId: '',
  rvNumber: '',
  rvDate: '',
  pcNumber: '',
  pcDate: '',
  remarks: '',
};
const EMPTY_LINE = { itemId: '', storageLocationId: '', quantity: '', remarks: '' };

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
}

function toDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function getErrorMessage(error) {
  return error.response?.data?.message || 'The receipt operation could not be completed.';
}

function makePayload(form, items) {
  return {
    ...form,
    items: items.map(({ itemId, storageLocationId, quantity, remarks }) => ({
      itemId,
      storageLocationId,
      quantity,
      remarks,
    })),
  };
}

function summarizeQuantities(items) {
  const totals = items.reduce((result, item) => {
    result[item.unitOfMeasure] = (result[item.unitOfMeasure] || 0) + item.quantity;
    return result;
  }, {});
  return Object.entries(totals).map(([unit, quantity]) => `${quantity} ${unit}`).join(', ') || '—';
}

export default function ReceiptOfItems() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [options, setOptions] = useState({ purchaseOrders: [], items: [], storageLocations: [] });
  const [receipts, setReceipts] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [lines, setLines] = useState([]);
  const [lineForm, setLineForm] = useState(EMPTY_LINE);
  const [editingLine, setEditingLine] = useState(-1);
  const [selectedId, setSelectedId] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [selectedPurchaseOrder, setSelectedPurchaseOrder] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const selectedItem = useMemo(
    () => options.items.find((item) => item._id === lineForm.itemId),
    [lineForm.itemId, options.items],
  );
  const canCreate = usePermission('receipt.create');
  const canEdit = usePermission('receipt.edit');
  const canSubmit = usePermission('receipt.submit');
  const submittedById = selectedReceipt?.submittedBy?._id || selectedReceipt?.submittedBy;
  const canApprove = usePermission('receipt.approve') && submittedById !== user?.id;
  const canReject = usePermission('receipt.reject') && submittedById !== user?.id;
  const canReturn = usePermission('receipt.return') && submittedById !== user?.id;
  const canPost = usePermission('receipt.post')
    && (selectedReceipt?.approvedBy?._id || selectedReceipt?.approvedBy) !== user?.id;
  const noMasterRecords = !loading && (!options.purchaseOrders.length || !options.items.length || !options.storageLocations.length);

  async function loadReceipts(query = search) {
    setReceipts(await receiptService.list(query));
  }

  useEffect(() => {
    let active = true;
    Promise.all([receiptService.getOptions(), receiptService.list()])
      .then(([receiptOptions, receiptRecords]) => {
        if (!active) return;
        setOptions(receiptOptions);
        setReceipts(receiptRecords);
      })
      .catch((requestError) => { if (active) setError(getErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function resetForm(clearSearch = false) {
    setForm(EMPTY_FORM);
    setLines([]);
    setLineForm(EMPTY_LINE);
    setEditingLine(-1);
    setSelectedId('');
    setSelectedReceipt(null);
    setSelectedPurchaseOrder(null);
    setError('');
    setMessage('');
    if (clearSearch) {
      setSearch('');
      loadReceipts('').catch((requestError) => setError(getErrorMessage(requestError)));
    }
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateLine(field, value) {
    setLineForm((current) => ({ ...current, [field]: value }));
  }

  function addOrUpdateLine(event) {
    event.preventDefault();
    setError('');
    const quantity = Number(lineForm.quantity);
    if (!selectedItem) return setError('Select an active item from the configured item records.');
    if (!lineForm.storageLocationId) return setError('Select an active storage location.');
    if (!Number.isFinite(quantity) || quantity <= 0) return setError('Enter a quantity greater than zero.');
    if (selectedItem.itemType === 'Asset' && !Number.isInteger(quantity)) {
      return setError('Asset quantities must be whole numbers.');
    }
    const location = options.storageLocations.find((entry) => entry._id === lineForm.storageLocationId);
    const line = {
      itemId: selectedItem._id,
      itemCode: selectedItem.itemCode,
      itemDescription: selectedItem.description,
      unitOfMeasure: selectedItem.unitOfMeasure,
      quantity,
      type: selectedItem.itemType,
      storageLocationId: location._id,
      storageLocationName: `${location.locationCode} — ${location.name}`,
      remarks: lineForm.remarks.trim(),
    };
    setLines((current) => {
      if (editingLine < 0) return [...current, line];
      return current.map((entry, index) => index === editingLine ? line : entry);
    });
    setLineForm(EMPTY_LINE);
    setEditingLine(-1);
  }

  function editLine(index) {
    const line = lines[index];
    setLineForm({
      itemId: line.itemId,
      storageLocationId: line.storageLocationId,
      quantity: String(line.quantity),
      remarks: line.remarks,
    });
    setEditingLine(index);
  }

  async function saveReceipt(event, update = false) {
    if (event) event.preventDefault();
    setError('');
    setMessage('');
    if (update && !selectedId) return setError('Select a saved receipt before updating it.');
    if (!update && selectedId) return setError('Clear the selected receipt before saving a new draft.');
    if (!form.receiptDate) return setError('Receipt Date is required.');
    if (!form.purchaseOrderId) return setError('Select a purchase order.');
    setSaving(true);
    try {
      const payload = makePayload(form, lines);
      const receipt = update
        ? await receiptService.update(selectedId, payload)
        : await receiptService.create(payload);
      setSelectedReceipt(receipt);
      setSelectedId(receipt._id);
      setSelectedPurchaseOrder(receipt.purchaseOrder);
      setFormFromReceipt(receipt);
      await loadReceipts();
      setMessage(update ? 'Receipt draft updated.' : 'Receipt draft saved.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  function setFormFromReceipt(receipt) {
    setForm({
      receiptDate: toDateInput(receipt.receiptDate),
      purchaseOrderId: receipt.purchaseOrder?._id || '',
      rvNumber: receipt.rvNumber || '',
      rvDate: toDateInput(receipt.rvDate),
      pcNumber: receipt.pcNumber || '',
      pcDate: toDateInput(receipt.pcDate),
      remarks: receipt.remarks || '',
    });
    setLines((receipt.items || []).map((line) => ({
      itemId: line.item?._id || line.item,
      itemCode: line.itemCode,
      itemDescription: line.itemDescription,
      unitOfMeasure: line.unitOfMeasure,
      quantity: line.quantity,
      type: line.type,
      storageLocationId: line.storageLocation?._id || line.storageLocation,
      storageLocationName: line.storageLocationName || line.storageLocation?.name || '',
      remarks: line.remarks || '',
    })));
  }

  function selectReceipt(receipt) {
    setSelectedId(receipt._id);
    setSelectedReceipt(receipt);
    setSelectedPurchaseOrder(receipt.purchaseOrder);
    setFormFromReceipt(receipt);
    setLineForm(EMPTY_LINE);
    setEditingLine(-1);
    setError('');
    setMessage('');
  }

  async function runAction(action, comments = '') {
    if (!selectedId) return setError('Select a receipt from the table first.');
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const receipt = await receiptService[action](selectedId, comments);
      setSelectedReceipt(receipt);
      setSelectedPurchaseOrder(receipt.purchaseOrder);
      setFormFromReceipt(receipt);
      await loadReceipts();
      setMessage(`Receipt ${receipt.receiptId} is now ${receipt.status.toLowerCase()}.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function handleSearch(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await loadReceipts(search);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  const isDraft = !selectedReceipt
    ? canCreate
    : canEdit && ['Draft', 'Returned for Correction'].includes(selectedReceipt.status);
  const itemOptions = options.items.map((item) => ({ id: item._id, label: `${item.itemCode} — ${item.description}` }));
  const locationOptions = options.storageLocations.map((location) => ({
    id: location._id,
    label: `${location.locationCode} — ${location.name}`,
  }));
  const purchaseOrderOptions = options.purchaseOrders.map((purchaseOrder) => ({
    id: purchaseOrder._id,
    label: `${purchaseOrder.poNumber} — ${purchaseOrder.itemDescription}`,
  }));

  if (loading && !receipts.length) return <Loading label="Loading receipts…" />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Receipt of Items"
        eyebrow="FUNCTIONS"
        description="Record received items and route receipts for authorization."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Functions' }, { label: 'Receipt of Items' }]}
        actions={selectedReceipt?.status === 'Posted' && selectedReceipt.items.some((line) => line.type === 'Asset')
          ? <Link className="button button--outline" to="/equipment-details">Complete Equipment Details</Link>
          : null}
      />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}
      {noMasterRecords && <div className="alert alert--info" role="status">Active purchase orders, items and storage locations are required. No operational options are fabricated.</div>}

      <section className="panel">
        <div className="panel__heading">
          <div>
            <h2>Receipt Information</h2>
            <p>{selectedReceipt ? `${selectedReceipt.receiptId} · ${selectedReceipt.status}` : 'A receipt ID is assigned by the backend when the draft is saved.'}</p>
          </div>
        </div>
        <form className="form-grid" onSubmit={(event) => saveReceipt(event)}>
          <div className="field">
            <label htmlFor="receiptId">Receipt ID</label>
            <input id="receiptId" value={selectedReceipt?.receiptId || 'Assigned on save'} readOnly />
          </div>
          <div className="field">
            <label htmlFor="receiptDate">Receipt Date <span aria-hidden="true">*</span></label>
            <input id="receiptDate" type="date" value={form.receiptDate} onChange={(event) => updateForm('receiptDate', event.target.value)} disabled={!isDraft} required />
          </div>
          <div className="field">
            <label htmlFor="purchaseOrderId">PO Number &amp; Description <span aria-hidden="true">*</span></label>
            <SearchableSelect
              id="purchaseOrderId"
              value={form.purchaseOrderId}
              options={purchaseOrderOptions}
              onChange={(value) => {
                updateForm('purchaseOrderId', value);
                setSelectedPurchaseOrder(options.purchaseOrders.find((entry) => entry._id === value) || null);
              }}
              placeholder="Search active purchase orders"
              disabled={!isDraft || !purchaseOrderOptions.length}
              required
            />
          </div>
          <div className="field field--wide">
            <label htmlFor="receiptPoDescription">Item Description</label>
            <textarea id="receiptPoDescription" rows="2" value={selectedPurchaseOrder?.itemDescription || ''} readOnly />
          </div>
          <div className="field">
            <label htmlFor="receiptVendor">Vendor Name</label>
            <input id="receiptVendor" value={selectedPurchaseOrder?.vendor?.vendorName || ''} readOnly />
          </div>
          <div className="field">
            <label htmlFor="receiptIndenter">Indenter Name</label>
            <input id="receiptIndenter" value={selectedPurchaseOrder?.indenter?.name || ''} readOnly />
          </div>
          <div className="field">
            <label htmlFor="rvNumber">R.V. No.</label>
            <input id="rvNumber" value={form.rvNumber} onChange={(event) => updateForm('rvNumber', event.target.value)} disabled={!isDraft} maxLength={100} />
          </div>
          <div className="field">
            <label htmlFor="rvDate">R.V. Date</label>
            <input id="rvDate" type="date" value={form.rvDate} onChange={(event) => updateForm('rvDate', event.target.value)} disabled={!isDraft} />
          </div>
          <div className="field">
            <label htmlFor="pcNumber">P.C. No.</label>
            <input id="pcNumber" value={form.pcNumber} onChange={(event) => updateForm('pcNumber', event.target.value)} disabled={!isDraft} maxLength={100} />
          </div>
          <div className="field">
            <label htmlFor="pcDate">P.C. Date</label>
            <input id="pcDate" type="date" value={form.pcDate} onChange={(event) => updateForm('pcDate', event.target.value)} disabled={!isDraft} />
          </div>
          <div className="field field--wide">
            <label htmlFor="receiptRemarks">Remarks</label>
            <textarea id="receiptRemarks" rows="2" value={form.remarks} onChange={(event) => updateForm('remarks', event.target.value)} disabled={!isDraft} maxLength={4000} />
          </div>
          {isDraft && (
            <div className="form-actions field--wide">
              <button className="button button--primary" type="submit" disabled={saving || !options.purchaseOrders.length || Boolean(selectedId)}>Save</button>
              <button className="button button--outline" type="button" onClick={() => saveReceipt(null, true)} disabled={saving || !selectedId}>Update</button>
              <button className="button button--outline" type="button" onClick={() => resetForm(true)} disabled={saving}>Clear</button>
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
              {canSubmit && <button className="button button--outline" type="button" onClick={() => runAction('submit')} disabled={saving || !selectedId || lines.length === 0}>Submit for approval</button>}
            </div>
          )}
          {selectedReceipt?.status === 'Pending Approval' && (canApprove || canReject || canReturn) && (
            <div className="form-actions field--wide">
              {canApprove && <button className="button button--primary" type="button" onClick={() => runAction('approve')} disabled={saving}>Approve</button>}
              {canReject && <button className="button button--outline" type="button" onClick={() => {
                const comments = window.prompt('Reason for rejecting this receipt (optional):');
                if (comments !== null) runAction('reject', comments);
              }} disabled={saving}>Reject</button>}
              {canReturn && <button className="button button--quiet" type="button" onClick={() => {
                const comments = window.prompt('Correction required:');
                if (comments !== null) runAction('return', comments);
              }} disabled={saving}>Return for correction</button>}
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
            </div>
          )}
          {selectedReceipt?.status === 'Approved' && canPost && (
            <div className="form-actions field--wide">
              <button className="button button--primary" type="button" onClick={() => runAction('post')} disabled={saving}>Post Receipt</button>
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
            </div>
          )}
          {selectedReceipt && !['Draft', 'Pending Approval', 'Approved', 'Returned for Correction'].includes(selectedReceipt.status) && (
            <div className="form-actions field--wide">
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
            </div>
          )}
        </form>
      </section>

      <section className="panel">
        <div className="panel__heading"><div><h2>Receipt Item Details</h2><p>Item description, unit and type are retrieved from the selected database item.</p></div></div>
        {isDraft && (
          <form className="form-grid receipt-line-form" onSubmit={addOrUpdateLine}>
            <div className="field">
              <label htmlFor="receiptItemId">Item Code <span aria-hidden="true">*</span></label>
              <SearchableSelect id="receiptItemId" value={lineForm.itemId} options={itemOptions} onChange={(value) => updateLine('itemId', value)} placeholder="Search item code or description" disabled={!itemOptions.length} required />
            </div>
            <div className="field">
              <label htmlFor="receiptUnit">Unit of Measure</label>
              <input id="receiptUnit" value={selectedItem?.unitOfMeasure || ''} readOnly />
            </div>
            <div className="field">
              <label htmlFor="receiptItemDescription">Item Description</label>
              <input id="receiptItemDescription" value={selectedItem?.description || ''} readOnly />
            </div>
            <div className="field">
              <label htmlFor="receiptQuantity">Quantity <span aria-hidden="true">*</span></label>
              <input id="receiptQuantity" type="number" min="0.000001" step={selectedItem?.itemType === 'Asset' ? '1' : 'any'} value={lineForm.quantity} onChange={(event) => updateLine('quantity', event.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="receiptItemType">Type</label>
              <input id="receiptItemType" value={selectedItem?.itemType || ''} readOnly />
            </div>
            <div className="field">
              <label htmlFor="receiptLocationId">Storage Location <span aria-hidden="true">*</span></label>
              <SearchableSelect id="receiptLocationId" value={lineForm.storageLocationId} options={locationOptions} onChange={(value) => updateLine('storageLocationId', value)} placeholder="Search storage locations" disabled={!locationOptions.length} required />
            </div>
            <div className="field field--wide">
              <label htmlFor="receiptItemRemarks">Remarks</label>
              <input id="receiptItemRemarks" value={lineForm.remarks} onChange={(event) => updateLine('remarks', event.target.value)} maxLength={2000} />
            </div>
            <div className="form-actions field--wide">
              <button className="button button--primary" type="submit" disabled={!itemOptions.length || !locationOptions.length}>{editingLine < 0 ? 'Add item' : 'Update item'}</button>
              {editingLine >= 0 && <button className="button button--outline" type="button" onClick={() => { setEditingLine(-1); setLineForm(EMPTY_LINE); }}>Cancel edit</button>}
            </div>
          </form>
        )}

        {lines.length === 0 ? <EmptyState title="No receipt items" message="Add database-backed items to this receipt draft." /> : (
          <>
            <div className="table-scroll">
              <table className="records-table">
                <thead><tr><th>Item Code</th><th>Item Description</th><th>Unit</th><th>Quantity</th><th>Type</th><th>Storage Location</th><th>Remarks</th>{isDraft && <th>Actions</th>}</tr></thead>
                <tbody>
                  {lines.map((line, index) => (
                    <tr key={`${line.itemId}-${index}`}>
                      <td>{line.itemCode}</td><td className="records-table__description">{line.itemDescription}</td><td>{line.unitOfMeasure}</td>
                      <td>{line.quantity}</td><td>{line.type}</td><td>{line.storageLocationName}</td><td>{line.remarks || '—'}</td>
                      {isDraft && <td className="attachment-actions">
                        <button className="link-button" type="button" onClick={() => editLine(index)}>Edit</button>
                        <button className="link-button" type="button" onClick={() => { setLines((current) => current.filter((_, lineIndex) => lineIndex !== index)); setEditingLine(-1); setLineForm(EMPTY_LINE); }}>Remove</button>
                      </td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="receipt-total"><strong>Total quantities:</strong> {summarizeQuantities(lines)}</p>
          </>
        )}
      </section>

      <section className="panel">
        <div className="panel__heading"><div><h2>Receipts</h2><p>Stored receipt records and their authorization status.</p></div></div>
        <form className="table-search" onSubmit={handleSearch}>
          <label htmlFor="receiptSearch">Search by Receipt ID, R.V. No. or PO Number</label>
          <input id="receiptSearch" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button className="button button--outline" type="submit" disabled={loading}>Search</button>
        </form>
        {loading ? <Loading label="Searching receipts…" /> : receipts.length === 0 ? (
          <EmptyState title="No receipts found" message="Saved receipts will appear here. No sample records are created." />
        ) : (
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>Receipt ID</th><th>Receipt Date</th><th>PO Number</th><th>Items</th><th>Total Quantities</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {receipts.map((receipt) => (
                  <tr key={receipt._id} className={selectedId === receipt._id ? 'is-selected' : ''}>
                    <td>{receipt.receiptId}</td><td>{formatDate(receipt.receiptDate)}</td><td>{receipt.purchaseOrder?.poNumber || '—'}</td>
                    <td>{receipt.items.length}</td><td>{summarizeQuantities(receipt.items)}</td>
                    <td><span className={`status-pill status-pill--${receipt.status.toLowerCase()}`}>{receipt.status}</span></td>
                    <td><button className="button button--quiet" type="button" onClick={() => selectReceipt(receipt)}>Select</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
