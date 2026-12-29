import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import SearchableSelect from '../components/common/SearchableSelect.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { usePermission } from '../hooks/usePermission.js';
import { equipmentIssueService } from '../services/equipmentIssueService.js';

const EMPTY_FORM = { requestDate: '', requestedById: '', approvedById: '', purpose: '', remarks: '' };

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
  return error.response?.data?.message || 'The equipment issue operation could not be completed.';
}

export default function EquipmentIssue() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [options, setOptions] = useState({ users: [], approvers: [], equipment: [] });
  const [requests, setRequests] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [equipmentIds, setEquipmentIds] = useState([]);
  const [equipmentId, setEquipmentId] = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canCreate = usePermission('equipmentIssue.create');
  const canEdit = usePermission('equipmentIssue.edit');
  const canSubmit = usePermission('equipmentIssue.submit');
  const approverId = selectedRequest?.approvedBy?._id || selectedRequest?.approvedBy;
  const submitterId = selectedRequest?.submittedBy?._id || selectedRequest?.submittedBy;
  const canApprove = usePermission('equipmentIssue.approve')
    && submitterId !== user?.id
    && (!approverId || approverId === user?.id);
  const canReject = usePermission('equipmentIssue.reject') && submitterId !== user?.id;
  const canReturn = usePermission('equipmentIssue.return') && submitterId !== user?.id;
  const canPost = usePermission('equipmentIssue.post')
    && (selectedRequest?.approvedBy?._id || selectedRequest?.approvedBy) !== user?.id;
  const isDraft = !selectedRequest
    ? canCreate
    : canEdit && ['Draft', 'Returned for Correction'].includes(selectedRequest.status);

  const equipmentOptions = options.equipment.map((entry) => ({
    id: entry._id,
    label: `${entry.equipmentId} — ${entry.itemCode} — ${entry.serialNumber || entry.item?.description || 'Equipment'} — ${entry.storageLocation?.name || ''}`,
  }));
  const userOptions = options.users.map((entry) => ({ id: entry._id, label: `${entry.userId} — ${entry.name}` }));
  const approverOptions = options.approvers.map((entry) => ({ id: entry._id, label: `${entry.userId} — ${entry.name} (${entry.role})` }));
  const savedEquipment = (selectedRequest?.equipment || [])
    .map((line) => line.equipment)
    .filter((entry) => entry && typeof entry === 'object');
  const selectedEquipment = equipmentIds
    .map((id) => options.equipment.find((entry) => entry._id === id) || savedEquipment.find((entry) => entry._id === id))
    .filter(Boolean);

  async function loadRequests(query = search) {
    setRequests(await equipmentIssueService.list(query));
  }

  useEffect(() => {
    let active = true;
    Promise.all([equipmentIssueService.getOptions(), equipmentIssueService.list()])
      .then(([issueOptions, records]) => {
        if (!active) return;
        setOptions(issueOptions);
        setRequests(records);
      })
      .catch((requestError) => { if (active) setError(getErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function resetForm(clearSearch = false) {
    setForm(EMPTY_FORM);
    setEquipmentIds([]);
    setEquipmentId('');
    setSelectedRequest(null);
    setSelectedId('');
    setError('');
    setMessage('');
    if (clearSearch) {
      setSearch('');
      loadRequests('').catch((requestError) => setError(getErrorMessage(requestError)));
    }
  }

  function setFormFromRequest(request) {
    setForm({
      requestDate: toDateInput(request.requestDate),
      requestedById: request.requestedBy?._id || '',
      approvedById: request.approvedBy?._id || '',
      purpose: request.purpose || '',
      remarks: request.remarks || '',
    });
    setEquipmentIds((request.equipment || []).map((line) => line.equipment?._id || line.equipment));
  }

  function selectRequest(request) {
    setSelectedId(request._id);
    setSelectedRequest(request);
    setFormFromRequest(request);
    setEquipmentId('');
    setError('');
    setMessage('');
  }

  function makePayload() {
    return { ...form, equipmentIds };
  }

  async function saveRequest(event, update = false) {
    if (event) event.preventDefault();
    setError('');
    setMessage('');
    if (update && !selectedId) return setError('Select a saved request before updating.');
    if (!update && selectedId) return setError('Clear the selected request before saving a new one.');
    if (!form.requestDate || !form.requestedById || !form.approvedById || !form.purpose.trim()) {
      return setError('Request Date, Requested By, Approved By and Purpose are required.');
    }
    setSaving(true);
    try {
      const request = update
        ? await equipmentIssueService.update(selectedId, makePayload())
        : await equipmentIssueService.create(makePayload());
      setSelectedId(request._id);
      setSelectedRequest(request);
      setFormFromRequest(request);
      await loadRequests();
      setMessage(update ? 'Equipment issue draft updated.' : 'Equipment issue draft saved.');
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
      await equipmentIssueService[action](selectedId, comments);
      const updatedRequests = await equipmentIssueService.list(search);
      setRequests(updatedRequests);
      const request = updatedRequests.find((entry) => entry._id === selectedId);
      if (request) {
        setSelectedRequest(request);
        setFormFromRequest(request);
      }
      setMessage(`Equipment issue request ${action === 'submit' ? 'submitted' : action === 'post' ? 'posted' : action === 'approve' ? 'approved' : 'rejected'}.`);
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

  function addEquipment() {
    if (!equipmentId) return setError('Select an available equipment record.');
    if (equipmentIds.includes(equipmentId)) return setError('This equipment is already on the request.');
    setEquipmentIds((current) => [...current, equipmentId]);
    setEquipmentId('');
    setError('');
  }

  if (loading && !requests.length) return <Loading label="Loading equipment issue requests…" />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Equipment Issue"
        eyebrow="FUNCTIONS"
        description="Issue tracked equipment records through a separate authorization and posting workflow."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Functions' }, { label: 'Equipment Issue' }]}
      />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}
      {!loading && !options.equipment.length && <div className="alert alert--info" role="status">No available equipment records are configured for issue.</div>}
      {!loading && (!userOptions.length || !approverOptions.length) && <div className="alert alert--info" role="status">Active users and authorized approvers must be configured before equipment issue requests can be saved.</div>}

      <section className="panel">
        <div className="panel__heading">
          <div><h2>Equipment Issue Request</h2><p>{selectedRequest ? `${selectedRequest.requestId} · ${selectedRequest.status}` : 'A request ID is assigned by the backend when the draft is saved.'}</p></div>
        </div>
        <form className="form-grid" onSubmit={(event) => saveRequest(event)}>
          <div className="field">
            <label htmlFor="equipmentIssueId">Request ID</label>
            <input id="equipmentIssueId" value={selectedRequest?.requestId || 'Assigned on save'} readOnly />
          </div>
          <div className="field">
            <label htmlFor="equipmentIssueDate">Request Date <span aria-hidden="true">*</span></label>
            <input id="equipmentIssueDate" type="date" value={form.requestDate} onChange={(event) => setForm((current) => ({ ...current, requestDate: event.target.value }))} disabled={!isDraft} required />
          </div>
          <div className="field">
            <label htmlFor="equipmentIssueRequestedBy">Requested By <span aria-hidden="true">*</span></label>
            <SearchableSelect id="equipmentIssueRequestedBy" value={form.requestedById} options={userOptions} onChange={(value) => setForm((current) => ({ ...current, requestedById: value }))} placeholder="Search user ID or name" disabled={!isDraft || !userOptions.length} required />
          </div>
          <div className="field">
            <label htmlFor="equipmentIssueApprover">Approved By <span aria-hidden="true">*</span></label>
            <SearchableSelect id="equipmentIssueApprover" value={form.approvedById} options={approverOptions} onChange={(value) => setForm((current) => ({ ...current, approvedById: value }))} placeholder="Search authorized approver" disabled={!isDraft || !approverOptions.length} required />
          </div>
          <div className="field field--wide">
            <label htmlFor="equipmentIssuePurpose">Purpose <span aria-hidden="true">*</span></label>
            <textarea id="equipmentIssuePurpose" rows="2" value={form.purpose} onChange={(event) => setForm((current) => ({ ...current, purpose: event.target.value }))} disabled={!isDraft} maxLength={2000} required />
          </div>
          <div className="field field--wide">
            <label htmlFor="equipmentIssueRemarks">Remarks</label>
            <textarea id="equipmentIssueRemarks" rows="2" value={form.remarks} onChange={(event) => setForm((current) => ({ ...current, remarks: event.target.value }))} disabled={!isDraft} maxLength={4000} />
          </div>
          {isDraft && (
            <div className="form-actions field--wide">
              <button className="button button--primary" type="submit" disabled={saving || Boolean(selectedId) || !userOptions.length || !approverOptions.length}>Save</button>
              <button className="button button--outline" type="button" onClick={() => saveRequest(null, true)} disabled={saving || !selectedId}>Update</button>
              <button className="button button--outline" type="button" onClick={() => resetForm(true)} disabled={saving}>Clear</button>
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
              {canSubmit && <button className="button button--outline" type="button" onClick={() => runAction('submit')} disabled={saving || !selectedId || !equipmentIds.length}>Submit for approval</button>}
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
        <div className="panel__heading"><div><h2>Equipment Selection</h2><p>Only available asset records can be selected. Posting updates equipment status and retains issue history.</p></div></div>
        {isDraft && (
          <div className="equipment-select-row">
            <div className="field">
              <label htmlFor="availableEquipment">Equipment</label>
              <SearchableSelect id="availableEquipment" value={equipmentId} options={equipmentOptions} onChange={setEquipmentId} placeholder="Search by equipment ID, item code or serial number" disabled={!equipmentOptions.length} />
            </div>
            <button className="button button--outline" type="button" onClick={addEquipment} disabled={!equipmentId}>Add</button>
          </div>
        )}
        {equipmentIds.length === 0 ? <EmptyState title="No equipment selected" message="Select available equipment records for this issue request." /> : (
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>Equipment ID</th><th>Item Code</th><th>Serial Number</th><th>Equipment Description</th><th>Storage Location</th>{isDraft && <th>Action</th>}</tr></thead>
              <tbody>
                {selectedEquipment.map((equipment) => (
                  <tr key={equipment._id}>
                    <td>{equipment.equipmentId}</td><td>{equipment.itemCode}</td><td>{equipment.serialNumber || '—'}</td>
                    <td>{equipment.item?.description || '—'}</td><td>{equipment.storageLocation?.name || '—'}</td>
                    {isDraft && <td><button className="link-button" type="button" onClick={() => setEquipmentIds((current) => current.filter((id) => id !== equipment._id))}>Remove</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel__heading"><div><h2>Equipment Issue History</h2><p>Issue requests remain traceable to equipment identification records.</p></div></div>
        <form className="table-search" onSubmit={handleSearch}>
          <label htmlFor="equipmentIssueSearch">Search by request ID, equipment ID, serial number or purpose</label>
          <input id="equipmentIssueSearch" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button className="button button--outline" type="submit" disabled={loading}>Search</button>
        </form>
        {loading ? <Loading label="Searching equipment issue history…" /> : requests.length === 0 ? (
          <EmptyState title="No equipment issue records" message="Saved and posted equipment issue requests will appear here." />
        ) : (
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>Request ID</th><th>Date</th><th>Requested By</th><th>Purpose</th><th>Equipment</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request._id} className={selectedId === request._id ? 'is-selected' : ''}>
                    <td>{request.requestId}</td><td>{formatDate(request.requestDate)}</td>
                    <td>{request.requestedBy?.userId} — {request.requestedBy?.name}</td><td>{request.purpose}</td>
                    <td>{request.equipment.map((line) => line.equipmentId).join(', ')}</td>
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
