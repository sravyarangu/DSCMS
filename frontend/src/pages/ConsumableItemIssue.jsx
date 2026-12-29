import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import SearchableSelect from '../components/common/SearchableSelect.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { usePermission } from '../hooks/usePermission.js';
import { consumableIssueService } from '../services/consumableIssueService.js';

const EMPTY_FORM = {
  requestDate: '',
  requestedById: '',
  approvedById: '',
  itemId: '',
  quantity: '',
  purpose: '',
  remarks: '',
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
  return error.response?.data?.message || 'The consumable item issue operation could not be completed.';
}

export default function ConsumableItemIssue() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [options, setOptions] = useState({ users: [], approvers: [], items: [] });
  const [issues, setIssues] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canCreate = usePermission('consumableIssue.create');
  const canEdit = usePermission('consumableIssue.edit');
  const canSubmit = usePermission('consumableIssue.submit');
  const approverId = selectedIssue?.approvedBy?._id || selectedIssue?.approvedBy;
  const submitterId = selectedIssue?.submittedBy?._id || selectedIssue?.submittedBy;
  const canApprove = usePermission('consumableIssue.approve')
    && submitterId !== user?.id
    && (!approverId || approverId === user?.id);
  const canReject = usePermission('consumableIssue.reject') && submitterId !== user?.id;
  const canReturn = usePermission('consumableIssue.return') && submitterId !== user?.id;
  const canPost = usePermission('consumableIssue.post')
    && (selectedIssue?.approvedBy?._id || selectedIssue?.approvedBy) !== user?.id;
  const isDraft = !selectedIssue
    ? canCreate
    : canEdit && ['Draft', 'Returned for Correction'].includes(selectedIssue.status);

  const itemOptions = useMemo(() => options.items.map((item) => ({
    id: item._id,
    label: `${item.itemCode} — ${item.description}`,
  })), [options.items]);
  const userOptions = options.users.map((entry) => ({ id: entry._id, label: `${entry.userId} — ${entry.name}` }));
  const approverOptions = options.approvers.map((entry) => ({ id: entry._id, label: `${entry.userId} — ${entry.name} (${entry.role})` }));
  const selectedItem = options.items.find((item) => item._id === form.itemId);
  const unreservedStock = selectedItem ? Math.max(0, selectedItem.availableStock - selectedItem.reservedStock) : null;

  async function loadIssues(query = search) {
    setIssues(await consumableIssueService.list(query));
  }

  useEffect(() => {
    let active = true;
    Promise.all([consumableIssueService.getOptions(), consumableIssueService.list()])
      .then(([issueOptions, records]) => {
        if (!active) return;
        setOptions(issueOptions);
        setIssues(records);
      })
      .catch((requestError) => { if (active) setError(getErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function resetForm(clearSearch = false) {
    setForm(EMPTY_FORM);
    setSelectedIssue(null);
    setSelectedId('');
    setError('');
    setMessage('');
    if (clearSearch) {
      setSearch('');
      loadIssues('').catch((requestError) => setError(getErrorMessage(requestError)));
    }
  }

  function setFormFromIssue(issue) {
    setForm({
      requestDate: toDateInput(issue.requestDate),
      requestedById: issue.requestedBy?._id || '',
      approvedById: issue.approvedBy?._id || '',
      itemId: issue.item?._id || issue.item || '',
      quantity: String(issue.quantity ?? ''),
      purpose: issue.purpose || '',
      remarks: issue.remarks || '',
    });
  }

  function selectIssue(issue) {
    setSelectedId(issue._id);
    setSelectedIssue(issue);
    setFormFromIssue(issue);
    setError('');
    setMessage('');
  }

  async function saveIssue(event, update = false) {
    if (event) event.preventDefault();
    setError('');
    setMessage('');
    if (update && !selectedId) return setError('Select a saved issue before updating.');
    if (!update && selectedId) return setError('Clear the selected issue before saving a new one.');
    if (!form.requestDate || !form.requestedById || !form.approvedById || !form.itemId || !form.purpose.trim()) {
      return setError('Request Date, Requested By, Approved By, Consumable Item and Purpose are required.');
    }
    if (!Number.isFinite(Number(form.quantity)) || Number(form.quantity) <= 0) {
      return setError('Enter an issue quantity greater than zero.');
    }
    setSaving(true);
    try {
      const issue = update
        ? await consumableIssueService.update(selectedId, form)
        : await consumableIssueService.create(form);
      setSelectedId(issue._id);
      setSelectedIssue(issue);
      setFormFromIssue(issue);
      await loadIssues();
      setMessage(update ? 'Consumable issue draft updated.' : 'Consumable issue draft saved.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function runAction(action, comments = '') {
    if (!selectedId) return setError('Select a saved issue from the history table first.');
    setError('');
    setMessage('');
    setSaving(true);
    try {
      await consumableIssueService[action](selectedId, comments);
      const updatedIssues = await consumableIssueService.list(search);
      setIssues(updatedIssues);
      const issue = updatedIssues.find((entry) => entry._id === selectedId);
      if (issue) {
        setSelectedIssue(issue);
        setFormFromIssue(issue);
      }
      setMessage(`Consumable issue ${action === 'submit' ? 'submitted' : action === 'post' ? 'posted' : action === 'approve' ? 'approved' : 'rejected'}.`);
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
      await loadIssues(search);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  if (loading && !issues.length) return <Loading label="Loading consumable item issues…" />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Consumable Item Issue"
        eyebrow="FUNCTIONS"
        description="Record authorized consumable issues separately from tracked equipment issues."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Functions' }, { label: 'Consumable Item Issue' }]}
      />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}
      {!loading && !options.items.length && <div className="alert alert--info" role="status">No active consumable items are configured in database master data.</div>}
      {!loading && (!userOptions.length || !approverOptions.length) && <div className="alert alert--info" role="status">Active users and authorized approvers must be configured before consumable issues can be saved.</div>}

      <section className="panel">
        <div className="panel__heading">
          <div><h2>Consumable Issue</h2><p>{selectedIssue ? `${selectedIssue.requestId} · ${selectedIssue.status}` : 'A request ID is assigned by the backend when the draft is saved.'}</p></div>
        </div>
        <form className="form-grid" onSubmit={(event) => saveIssue(event)}>
          <div className="field">
            <label htmlFor="consumableIssueRequestId">Request ID</label>
            <input id="consumableIssueRequestId" value={selectedIssue?.requestId || 'Assigned on save'} readOnly />
          </div>
          <div className="field">
            <label htmlFor="consumableIssueDate">Request Date <span aria-hidden="true">*</span></label>
            <input id="consumableIssueDate" type="date" value={form.requestDate} onChange={(event) => setForm((current) => ({ ...current, requestDate: event.target.value }))} disabled={!isDraft} required />
          </div>
          <div className="field">
            <label htmlFor="consumableIssueRequestedBy">Requested By <span aria-hidden="true">*</span></label>
            <SearchableSelect id="consumableIssueRequestedBy" value={form.requestedById} options={userOptions} onChange={(value) => setForm((current) => ({ ...current, requestedById: value }))} placeholder="Search user ID or name" disabled={!isDraft || !userOptions.length} required />
          </div>
          <div className="field">
            <label htmlFor="consumableIssueApprover">Approved By <span aria-hidden="true">*</span></label>
            <SearchableSelect id="consumableIssueApprover" value={form.approvedById} options={approverOptions} onChange={(value) => setForm((current) => ({ ...current, approvedById: value }))} placeholder="Search authorized approver" disabled={!isDraft || !approverOptions.length} required />
          </div>
          <div className="field">
            <label htmlFor="consumableIssueItem">Consumable Item <span aria-hidden="true">*</span></label>
            <SearchableSelect id="consumableIssueItem" value={form.itemId} options={itemOptions} onChange={(value) => setForm((current) => ({ ...current, itemId: value }))} placeholder="Search item code or description" disabled={!isDraft || !itemOptions.length} required />
          </div>
          <div className="field">
            <label htmlFor="consumableIssueQuantity">Issue Quantity <span aria-hidden="true">*</span></label>
            <input id="consumableIssueQuantity" type="number" min="0.000001" step="any" value={form.quantity} onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))} disabled={!isDraft} required />
          </div>
          <div className="field">
            <label htmlFor="consumableIssueUnit">Unit of Measure</label>
            <input id="consumableIssueUnit" value={selectedItem?.unitOfMeasure || selectedIssue?.unitOfMeasure || ''} readOnly />
          </div>
          <div className="field">
            <label htmlFor="consumableIssueStock">Available Unreserved Stock</label>
            <input id="consumableIssueStock" value={unreservedStock === null ? '' : `${unreservedStock} ${selectedItem?.unitOfMeasure || ''}`} readOnly />
          </div>
          <div className="field field--wide">
            <label htmlFor="consumableIssuePurpose">Purpose <span aria-hidden="true">*</span></label>
            <textarea id="consumableIssuePurpose" rows="2" value={form.purpose} onChange={(event) => setForm((current) => ({ ...current, purpose: event.target.value }))} disabled={!isDraft} maxLength={2000} required />
          </div>
          <div className="field field--wide">
            <label htmlFor="consumableIssueRemarks">Remarks</label>
            <textarea id="consumableIssueRemarks" rows="2" value={form.remarks} onChange={(event) => setForm((current) => ({ ...current, remarks: event.target.value }))} disabled={!isDraft} maxLength={4000} />
          </div>
          {isDraft && (
            <div className="form-actions field--wide">
              <button className="button button--primary" type="submit" disabled={saving || Boolean(selectedId) || !userOptions.length || !approverOptions.length || !itemOptions.length}>Save</button>
              <button className="button button--outline" type="button" onClick={() => saveIssue(null, true)} disabled={saving || !selectedId}>Update</button>
              <button className="button button--outline" type="button" onClick={() => resetForm(true)} disabled={saving}>Clear</button>
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
              {canSubmit && <button className="button button--outline" type="button" onClick={() => runAction('submit')} disabled={saving || !selectedId}>Submit for approval</button>}
            </div>
          )}
          {selectedIssue?.status === 'Pending Approval' && (canApprove || canReject || canReturn) && (
            <div className="form-actions field--wide">
              {canApprove && <button className="button button--primary" type="button" onClick={() => runAction('approve')} disabled={saving}>Approve</button>}
              {canReject && <button className="button button--outline" type="button" onClick={() => {
                const comments = window.prompt('Reason for rejecting this issue (optional):');
                if (comments !== null) runAction('reject', comments);
              }} disabled={saving}>Reject</button>}
              {canReturn && <button className="button button--quiet" type="button" onClick={() => {
                const comments = window.prompt('Correction required:');
                if (comments !== null) runAction('return', comments);
              }} disabled={saving}>Return for correction</button>}
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
            </div>
          )}
          {selectedIssue?.status === 'Approved' && canPost && (
            <div className="form-actions field--wide">
              <button className="button button--primary" type="button" onClick={() => runAction('post')} disabled={saving}>Post Issue</button>
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
            </div>
          )}
          {selectedIssue && !['Draft', 'Pending Approval', 'Approved', 'Returned for Correction'].includes(selectedIssue.status) && (
            <div className="form-actions field--wide"><button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button></div>
          )}
        </form>
      </section>

      <section className="panel">
        <div className="panel__heading"><div><h2>Consumable Issue History</h2><p>Stock deductions and transaction history are created only after authorized posting.</p></div></div>
        <form className="table-search" onSubmit={handleSearch}>
          <label htmlFor="consumableIssueSearch">Search by request ID, item code, description or purpose</label>
          <input id="consumableIssueSearch" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button className="button button--outline" type="submit" disabled={loading}>Search</button>
        </form>
        {loading ? <Loading label="Searching consumable issue history…" /> : issues.length === 0 ? (
          <EmptyState title="No consumable issue records" message="Saved and posted consumable issue requests will appear here." />
        ) : (
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>Request ID</th><th>Date</th><th>Requested By</th><th>Item</th><th>Quantity</th><th>Purpose</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {issues.map((issue) => (
                  <tr key={issue._id} className={selectedId === issue._id ? 'is-selected' : ''}>
                    <td>{issue.requestId}</td><td>{formatDate(issue.requestDate)}</td>
                    <td>{issue.requestedBy?.userId} — {issue.requestedBy?.name}</td>
                    <td>{issue.itemCode} — {issue.itemDescription}</td><td>{issue.quantity} {issue.unitOfMeasure}</td>
                    <td>{issue.purpose}</td><td><span className={`status-pill status-pill--${issue.status.toLowerCase()}`}>{issue.status}</span></td>
                    <td><button className="button button--quiet" type="button" onClick={() => selectIssue(issue)}>Select</button></td>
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
