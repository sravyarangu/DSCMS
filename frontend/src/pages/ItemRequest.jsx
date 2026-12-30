import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import SearchableSelect from '../components/common/SearchableSelect.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { usePermission } from '../hooks/usePermission.js';
import { itemService } from '../services/itemService.js';
import { itemIssueRequestService } from '../services/itemIssueRequestService.js';

const EMPTY_FORM = { requestDate: '', requestedById: '', system: '', subsystem: '', custodianId: '', purpose: '', remarks: '' };
const EMPTY_LINE = { itemId: '', quantity: '', need: 'Replacement', remarks: '' };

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
  return error.response?.data?.message || 'The item request operation could not be completed.';
}

function makePayload(form, lines) {
  return {
    ...form,
    items: lines.map((line) => ({
      itemId: line.itemId,
      quantity: line.quantity,
      need: line.need,
      remarks: line.remarks,
    })),
  };
}

function summarizeQuantities(lines) {
  const totals = lines.reduce((result, line) => {
    result[line.unitOfMeasure] = (result[line.unitOfMeasure] || 0) + line.quantity;
    return result;
  }, {});
  return Object.entries(totals).map(([unit, quantity]) => `${quantity} ${unit}`).join(', ') || '—';
}

export default function ItemRequest() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [options, setOptions] = useState({ users: [], items: [], destinations: [] });
  const [requests, setRequests] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [lines, setLines] = useState([]);
  const [lineForm, setLineForm] = useState(EMPTY_LINE);
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [editingLine, setEditingLine] = useState(-1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canCreate = usePermission('itemRequest.create');
  const canEdit = usePermission('itemRequest.edit');
  const canSubmit = usePermission('itemRequest.submit');
  const assignedCustodianId = selectedRequest?.approvedBy?._id || selectedRequest?.approvedBy;
  const canDecide = assignedCustodianId === user?.id
    && (selectedRequest?.submittedBy?._id || selectedRequest?.submittedBy) !== user?.id;
  const canApprove = usePermission('itemRequest.approve') && canDecide;
  const canReject = usePermission('itemRequest.reject') && canDecide;
  const canReturn = usePermission('itemRequest.return') && canDecide;
  const canPost = usePermission('itemRequest.post')
    && (selectedRequest?.approvedBy?._id || selectedRequest?.approvedBy) !== user?.id;
  const isDraft = !selectedRequest
    ? canCreate
    : canEdit && ['Draft', 'Returned for Correction'].includes(selectedRequest.status);

  const itemOptions = useMemo(
    () => options.items.map((item) => ({ id: item._id, label: `${item.itemCode} — ${item.description}` })),
    [options.items],
  );
  const activeLineItem = selectedItem?._id === lineForm.itemId ? selectedItem : null;
  const noRequestOptions = !loading && (!options.users.length || !options.destinations.length);
  const systems = [...new Set(options.destinations.map(({ system }) => system))].sort();
  const availableDestinations = options.destinations.filter(({ system }) => system === form.system);
  const subsystems = [...new Set(availableDestinations.map(({ subsystem }) => subsystem))].sort();
  const selectedDestination = availableDestinations.find(({ subsystem }) => subsystem === form.subsystem);
  const custodianOptions = selectedDestination?.custodians || [];

  async function loadRequests(query = search) {
    setRequests(await itemIssueRequestService.list(query));
  }

  useEffect(() => {
    let active = true;
    Promise.all([itemIssueRequestService.getOptions(), itemIssueRequestService.list()])
      .then(([requestOptions, records]) => {
        if (!active) return;
        setOptions(requestOptions);
        setRequests(records);
      })
      .catch((requestError) => { if (active) setError(getErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!lineForm.itemId) {
      setSelectedItem(null);
      return () => { active = false; };
    }
    itemService.getById(lineForm.itemId)
      .then((item) => { if (active) setSelectedItem(item); })
      .catch((requestError) => { if (active) setError(getErrorMessage(requestError)); });
    return () => { active = false; };
  }, [lineForm.itemId]);

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetForm(clearSearch = false) {
    setForm(EMPTY_FORM);
    setLines([]);
    setLineForm(EMPTY_LINE);
    setSelectedRequest(null);
    setSelectedId('');
    setEditingLine(-1);
    setError('');
    setMessage('');
    if (clearSearch) {
      setSearch('');
      loadRequests('').catch((requestError) => setError(getErrorMessage(requestError)));
    }
  }

  function addOrUpdateLine(event) {
    event.preventDefault();
    setError('');
    const quantity = Number(lineForm.quantity);
    if (!activeLineItem) return setError('Wait for the selected item details to load, then add the item.');
    if (!Number.isFinite(quantity) || quantity <= 0) return setError('Enter a requested quantity greater than zero.');
    const available = Math.max(0, activeLineItem.availableStock - activeLineItem.reservedStock);
    const existingQuantity = lines.reduce((total, line, index) => (
      index !== editingLine && line.itemId === activeLineItem._id ? total + line.quantity : total
    ), 0);
    if (quantity + existingQuantity > available) return setError(`Requested quantity exceeds available unreserved stock (${available} ${activeLineItem.unitOfMeasure}).`);
    const line = {
      itemId: activeLineItem._id,
      itemCode: activeLineItem.itemCode,
      itemDescription: activeLineItem.description,
      thresholdLevel: activeLineItem.thresholdLevel,
      stockLevel: activeLineItem.availableStock,
      reservedStock: activeLineItem.reservedStock,
      unitOfMeasure: activeLineItem.unitOfMeasure,
      quantity,
      need: lineForm.need,
      itemType: activeLineItem.itemType,
      remarks: lineForm.remarks.trim(),
    };
    setLines((current) => editingLine < 0
      ? [...current, line]
      : current.map((entry, index) => index === editingLine ? line : entry));
    setLineForm(EMPTY_LINE);
    setEditingLine(-1);
  }

  function setFormFromRequest(request) {
    setForm({
      requestDate: toDateInput(request.requestDate),
      requestedById: request.requestedBy?._id || '',
      system: request.system || '',
      subsystem: request.subsystem || '',
      custodianId: request.approvedBy?._id || request.approvedBy || '',
      purpose: request.purpose || '',
      remarks: request.remarks || '',
    });
    setLines((request.items || []).map((line) => ({
      itemId: line.item?._id || line.item,
      itemCode: line.itemCode,
      itemDescription: line.itemDescription,
      thresholdLevel: line.thresholdLevel,
      stockLevel: line.stockLevel,
      reservedStock: line.reservedStock,
      unitOfMeasure: line.unitOfMeasure,
      quantity: line.quantity,
      need: line.need,
      itemType: line.itemType,
      remarks: line.remarks || '',
    })));
  }

  function selectRequest(request) {
    setSelectedId(request._id);
    setSelectedRequest(request);
    setFormFromRequest(request);
    setLineForm(EMPTY_LINE);
    setEditingLine(-1);
    setError('');
    setMessage('');
  }

  async function saveRequest(event, update = false) {
    if (event) event.preventDefault();
    setError('');
    setMessage('');
    if (update && !selectedId) return setError('Select a saved request before updating.');
    if (!update && selectedId) return setError('Clear the selected request before saving a new one.');
    if (!form.requestDate || !form.requestedById || !form.system || !form.subsystem || !form.custodianId || !form.purpose.trim()) {
      return setError('Request Date, Requested By, System, Subsystem, Custodian and Purpose are required.');
    }
    setSaving(true);
    try {
      const request = update
        ? await itemIssueRequestService.update(selectedId, makePayload(form, lines))
        : await itemIssueRequestService.create(makePayload(form, lines));
      setSelectedId(request._id);
      setSelectedRequest(request);
      setFormFromRequest(request);
      await loadRequests();
      setMessage(update ? 'Item request draft updated.' : 'Item request draft saved.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function runAction(action, comments = '') {
    if (!selectedId) return setError('Select a request from the table first.');
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const actionMessage = await itemIssueRequestService[action](selectedId, comments);
      const updatedRequest = await itemIssueRequestService.list(search);
      setRequests(updatedRequest);
      const record = updatedRequest.find((entry) => entry._id === selectedId);
      if (record) {
        setSelectedRequest(record);
        setFormFromRequest(record);
      }
      setMessage(actionMessage || `Item request ${action === 'submit' ? 'submitted' : action === 'post' ? 'posted' : action === 'approve' ? 'approved' : 'rejected'}.`);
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
      await loadRequests(search);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  function editLine(index) {
    const line = lines[index];
    setEditingLine(index);
    setLineForm({ itemId: line.itemId, quantity: String(line.quantity), need: line.need, remarks: line.remarks });
  }

  const requestedByOptions = options.users.map((entry) => ({ id: entry._id, label: `${entry.userId} — ${entry.name}` }));
  if (loading && !requests.length) return <Loading label="Loading item requests…" />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Item Request"
        eyebrow="FUNCTIONS"
        description="Request consumable items through approval before authorized issue posting."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Functions' }, { label: 'Item Request' }]}
        actions={<button className="button button--outline" type="button" onClick={() => navigate('/item-help')}>Item Help Details</button>}
      />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}
      {noRequestOptions && <div className="alert alert--info" role="status">Active requesters and imported System/Subsystem Custodian assignments must be configured before item requests can be saved.</div>}

      <section className="panel">
        <div className="panel__heading">
          <div><h2>Request Information</h2><p>{selectedRequest ? `${selectedRequest.requestId} · ${selectedRequest.status}` : 'A request ID is assigned by the backend when the draft is saved.'}</p></div>
        </div>
        <form className="form-grid" onSubmit={(event) => saveRequest(event)}>
          <div className="field">
            <label htmlFor="itemRequestId">Request ID</label>
            <input id="itemRequestId" value={selectedRequest?.requestId || 'Assigned on save'} readOnly />
          </div>
          <div className="field">
            <label htmlFor="itemRequestDate">Request Date <span aria-hidden="true">*</span></label>
            <input id="itemRequestDate" type="date" value={form.requestDate} onChange={(event) => updateForm('requestDate', event.target.value)} disabled={!isDraft} required />
          </div>
          <div className="field">
            <label htmlFor="requestedBy">Requested By <span aria-hidden="true">*</span></label>
            <SearchableSelect id="requestedBy" value={form.requestedById} options={requestedByOptions} onChange={(value) => updateForm('requestedById', value)} placeholder="Search user ID or name" disabled={!isDraft || !requestedByOptions.length} required />
          </div>
          <label className="field">System <select value={form.system} onChange={(event) => setForm((current) => ({
            ...current,
            system: event.target.value,
            subsystem: '',
            custodianId: '',
          }))} disabled={!isDraft || !systems.length} required>
            <option value="">Select System</option>{systems.map((system) => <option key={system} value={system}>{system}</option>)}
          </select></label>
          <label className="field">Subsystem <select value={form.subsystem} onChange={(event) => {
            const subsystem = event.target.value;
            const destination = availableDestinations.find((entry) => entry.subsystem === subsystem);
            setForm((current) => ({
              ...current,
              subsystem,
              custodianId: destination?.custodians.length === 1 ? String(destination.custodians[0].id) : '',
            }));
          }} disabled={!isDraft || !form.system || !subsystems.length} required>
            <option value="">Select Subsystem</option>{subsystems.map((subsystem) => <option key={subsystem} value={subsystem}>{subsystem}</option>)}
          </select></label>
          <label className="field">Custodian / Approver <select value={form.custodianId} onChange={(event) => updateForm('custodianId', event.target.value)} disabled={!isDraft || !custodianOptions.length} required>
            <option value="">Select Custodian</option>{custodianOptions.map((custodian) => <option key={custodian.id} value={custodian.id}>{custodian.userId} — {custodian.name}</option>)}
          </select><span className="field-hint">Resolved from the uploaded Excel Custodian ID for this System and Subsystem.</span></label>
          <div className="field field--wide">
            <label htmlFor="itemRequestPurpose">Purpose <span aria-hidden="true">*</span></label>
            <textarea id="itemRequestPurpose" rows="2" value={form.purpose} onChange={(event) => updateForm('purpose', event.target.value)} disabled={!isDraft} maxLength={2000} required />
          </div>
          <div className="field field--wide">
            <label htmlFor="itemRequestRemarks">Remarks</label>
            <textarea id="itemRequestRemarks" rows="2" value={form.remarks} onChange={(event) => updateForm('remarks', event.target.value)} disabled={!isDraft} maxLength={4000} />
          </div>
          {isDraft && (
            <div className="form-actions field--wide">
              <button className="button button--primary" type="submit" disabled={saving || Boolean(selectedId) || noRequestOptions}>Save</button>
              <button className="button button--outline" type="button" onClick={() => saveRequest(null, true)} disabled={saving || !selectedId}>Update</button>
              <button className="button button--outline" type="button" onClick={() => resetForm(true)} disabled={saving}>Clear</button>
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
              {canSubmit && <button className="button button--outline" type="button" onClick={() => runAction('submit')} disabled={saving || !selectedId || !lines.length}>Submit for approval</button>}
            </div>
          )}
          {selectedRequest?.status === 'Pending Approval' && (canApprove || canReject || canReturn) && (
            <div className="form-actions field--wide">
              {canApprove && <button className="button button--primary" type="button" onClick={() => runAction('approve')} disabled={saving}>Approve</button>}
              {canReject && <button className="button button--outline" type="button" onClick={() => {
                const comments = window.prompt('Reason for rejecting this request (optional):');
                if (comments !== null) runAction('reject', comments);
              }} disabled={saving}>Reject</button>}
              {canReturn && <button className="button button--quiet" type="button" onClick={() => {
                const comments = window.prompt('Correction required:');
                if (comments !== null) runAction('return', comments);
              }} disabled={saving}>Return for correction</button>}
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
            </div>
          )}
          {selectedRequest?.status === 'Approved' && canPost && (
            <div className="form-actions field--wide">
              <button className="button button--primary" type="button" onClick={() => runAction('post')} disabled={saving}>Post Issue</button>
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
            </div>
          )}
          {selectedRequest && !['Draft', 'Pending Approval', 'Approved', 'Returned for Correction'].includes(selectedRequest.status) && (
            <div className="form-actions field--wide"><button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button></div>
          )}
        </form>
      </section>

      <section className="panel">
        <div className="panel__heading"><div><h2>Item Request Details</h2><p>Stock and threshold figures come from the selected database item.</p></div></div>
        {isDraft && (
          <form className="form-grid receipt-line-form" onSubmit={addOrUpdateLine}>
            <div className="field">
              <label htmlFor="requestItem">Item Code <span aria-hidden="true">*</span></label>
              <SearchableSelect id="requestItem" value={lineForm.itemId} options={itemOptions} onChange={(value) => setLineForm((current) => ({ ...current, itemId: value }))} placeholder="Search item code or description" disabled={!itemOptions.length} required />
            </div>
            <div className="field">
              <label htmlFor="requestThreshold">Threshold Level</label>
              <input id="requestThreshold" value={activeLineItem?.thresholdLevel ?? ''} readOnly />
            </div>
            <div className="field">
              <label htmlFor="requestStock">Stock Level</label>
              <input id="requestStock" value={activeLineItem?.availableStock ?? ''} readOnly />
            </div>
            <div className="field">
              <label htmlFor="requestReserved">Reserved Stock</label>
              <input id="requestReserved" value={activeLineItem?.reservedStock ?? ''} readOnly />
            </div>
            <div className="field">
              <label htmlFor="requestUnit">Unit of Measure</label>
              <input id="requestUnit" value={activeLineItem?.unitOfMeasure || ''} readOnly />
            </div>
            <div className="field">
              <label htmlFor="requestQuantity">Quantity <span aria-hidden="true">*</span></label>
              <input id="requestQuantity" type="number" min="0.000001" step="any" value={lineForm.quantity} onChange={(event) => setLineForm((current) => ({ ...current, quantity: event.target.value }))} required />
            </div>
            <div className="field">
              <label htmlFor="requestNeed">Need</label>
              <select id="requestNeed" value={lineForm.need} onChange={(event) => setLineForm((current) => ({ ...current, need: event.target.value }))}>
                <option value="Replacement">Replacement</option><option value="Consumables">Consumables</option><option value="Others">Others</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="requestItemType">Item Type</label>
              <input id="requestItemType" value={activeLineItem?.itemType || ''} readOnly />
            </div>
            <div className="field field--wide">
              <label htmlFor="requestItemRemarks">Remarks</label>
              <input id="requestItemRemarks" value={lineForm.remarks} onChange={(event) => setLineForm((current) => ({ ...current, remarks: event.target.value }))} maxLength={2000} />
            </div>
            <div className="form-actions field--wide">
              <button className="button button--primary" type="submit" disabled={!activeLineItem}>{editingLine < 0 ? 'Add item' : 'Update item'}</button>
              {editingLine >= 0 && <button className="button button--outline" type="button" onClick={() => { setEditingLine(-1); setLineForm(EMPTY_LINE); }}>Cancel edit</button>}
            </div>
          </form>
        )}
        {lines.length === 0 ? <EmptyState title="No requested items" message="Add database-backed consumable items to this draft." /> : (
          <>
            <div className="table-scroll">
              <table className="records-table">
                <thead><tr><th>Item Code</th><th>Item Description</th><th>Threshold</th><th>Stock</th><th>Reserved</th><th>Unit</th><th>Quantity</th><th>Need</th><th>Type</th><th>Remarks</th>{isDraft && <th>Actions</th>}</tr></thead>
                <tbody>
                  {lines.map((line, index) => (
                    <tr key={`${line.itemId}-${index}`}>
                      <td>{line.itemCode}</td><td className="records-table__description">{line.itemDescription}</td><td>{line.thresholdLevel}</td>
                      <td>{line.stockLevel}</td><td>{line.reservedStock}</td><td>{line.unitOfMeasure}</td><td>{line.quantity}</td>
                      <td>{line.need}</td><td>{line.itemType}</td><td>{line.remarks || '—'}</td>
                      {isDraft && <td className="attachment-actions">
                        <button className="link-button" type="button" onClick={() => {
                          const current = lines[index];
                          setEditingLine(index);
                          setLineForm({ itemId: current.itemId, quantity: String(current.quantity), need: current.need, remarks: current.remarks });
                        }}>Edit</button>
                        <button className="link-button" type="button" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Remove</button>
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
        <div className="panel__heading"><div><h2>Item Requests</h2><p>Stored request records and authorization status.</p></div></div>
        <form className="table-search" onSubmit={handleSearch}>
          <label htmlFor="itemRequestSearch">Search by Request ID, purpose, item code or description</label>
          <input id="itemRequestSearch" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button className="button button--outline" type="submit" disabled={loading}>Search</button>
        </form>
        {loading ? <Loading label="Searching item requests…" /> : requests.length === 0 ? (
          <EmptyState title="No item requests found" message="Saved item requests will appear here. No sample records are created." />
        ) : (
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>Request ID</th><th>Date</th><th>Requested By</th><th>Purpose</th><th>Items</th><th>Quantities</th><th>System / Subsystem</th><th>Custodian</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request._id} className={selectedId === request._id ? 'is-selected' : ''}>
                    <td>{request.requestId}</td><td>{formatDate(request.requestDate)}</td>
                    <td>{request.requestedBy?.userId} — {request.requestedBy?.name}</td><td>{request.purpose}</td><td>{request.items.length}</td>
                    <td>{summarizeQuantities(request.items)}</td><td>{request.system || '—'} / {request.subsystem || '—'}</td><td>{request.approvedBy?.userId} — {request.approvedBy?.name}</td>
                    <td><span className={`status-pill status-pill--${request.status.toLowerCase()}`}>{request.status}</span></td>
                    <td><button className="button button--quiet" type="button" onClick={() => selectRequest(request)}>Select</button></td>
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
