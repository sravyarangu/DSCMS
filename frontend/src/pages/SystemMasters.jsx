import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { masterDataService } from '../services/masterDataService.js';
import { genericMasterService } from '../services/genericMasterService.js';
import { useAuth } from '../hooks/useAuth.js';

const TABS = [
  { id: 'systems', label: 'Systems' },
  { id: 'subsystems', label: 'Subsystems' },
  { id: 'healthConditions', label: 'Health Conditions' },
];

const EMPTY_FORM = { name: '', description: '', systemCode: '', systemCategory: '', system: '', stageId: '', userId: '', regStatus: '', regTime: '' };

function errorMessage(error, fallback) {
  return error.response?.data?.message || fallback;
}

function Status({ record }) {
  return (
    <span className={`status-pill status-pill--${record.approvalStatus}`}>
      {record.approvalStatus}{record.isActive ? '' : ' / inactive'}
    </span>
  );
}

export default function SystemMasters() {
  const { user } = useAuth();
  const canManage = ['Administrative', 'Supervisor', 'Engineer', 'Approver'].includes(user?.role);
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(TABS.some(({ id }) => id === requestedTab) ? requestedTab : 'systems');
  const [systems, setSystems] = useState([]);
  const [subsystems, setSubsystems] = useState([]);
  const [healthConditions, setHealthConditions] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const [systemRecords, subsystemRecords, conditionRecords] = await Promise.all([
      masterDataService.listSystems(),
      masterDataService.listSubsystems(),
      masterDataService.listHealthConditions(),
    ]);
    setSystems(systemRecords);
    setSubsystems(subsystemRecords);
    setHealthConditions(conditionRecords);
  }, []);

  useEffect(() => {
    load()
      .catch((requestError) => setError(errorMessage(requestError, 'Master data could not be loaded.')))
      .finally(() => setLoading(false));
  }, [load]);

  function resetForm() {
    setEditing(null);
    setForm(EMPTY_FORM);
  }

  function editRecord(record) {
    setEditing(record);
    setForm({
      name: record.name,
      description: record.description || record.name,
      systemCode: record.systemCode || '',
      systemCategory: record.systemCategory || '',
      stageId: record.stageId || '',
      userId: record.userId || '',
      regStatus: record.regStatus || '',
      regTime: record.regTime ? new Date(record.regTime).toISOString().slice(0, 16) : record.createdAt ? new Date(record.createdAt).toISOString().slice(0, 16) : '',
      system: typeof record.system === 'object' ? record.system?._id || '' : record.system || '',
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
      if (activeTab === 'systems') {
        const systemValues = { ...form, name: form.description || form.name };
        if (editing) await masterDataService.updateSystem(editing._id, systemValues);
        else await masterDataService.createSystem(systemValues);
      } else if (activeTab === 'subsystems') {
        if (editing) await masterDataService.updateSubsystem(editing._id, form);
        else await masterDataService.createSubsystem(form);
      } else if (editing) {
        await masterDataService.updateHealthCondition(editing._id, { name: form.name });
      } else {
        await masterDataService.createHealthCondition({ name: form.name });
      }
      resetForm();
      await load();
      setMessage(editing ? 'Master record updated; changed values require approval.' : 'Master record created and is pending approval.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Master record could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(record, changes, actionMessage) {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const update = activeTab === 'systems' ? masterDataService.updateSystem
        : activeTab === 'subsystems' ? masterDataService.updateSubsystem
          : masterDataService.updateHealthCondition;
      await update(record._id, changes);
      await load();
      setMessage(actionMessage);
    } catch (requestError) {
      setError(errorMessage(requestError, 'Master record could not be updated.'));
    } finally {
      setSaving(false);
    }
  }

  async function approve(record) {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const approval = activeTab === 'systems' ? masterDataService.approveSystem
        : activeTab === 'subsystems' ? masterDataService.approveSubsystem
          : masterDataService.approveHealthCondition;
      await approval(record._id);
      await load();
      setMessage(`${record.name} approved.`);
    } catch (requestError) {
      setError(errorMessage(requestError, 'Master record could not be approved.'));
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecord(record) {
    if (!window.confirm(`Delete ${record.systemCode || record.subcategoryCode || record.name}?`)) return;
    setSaving(true); setError(''); setMessage('');
    try {
      if (activeTab === 'systems') await genericMasterService.remove('systems', record._id);
      else await masterDataService.deleteSubsystem(record._id);
      await load(); setMessage('Record deleted.');
    } catch (requestError) { setError(errorMessage(requestError, 'Record could not be deleted.')); }
    finally { setSaving(false); }
  }

  if (loading) return <Loading label="Loading inventory masters…" />;

  const records = activeTab === 'systems' ? systems
    : activeTab === 'subsystems' ? subsystems
      : healthConditions;
  const canManageTab = canManage && (activeTab !== 'healthConditions' || user?.role === 'Administrative');
  const nameLabel = activeTab === 'systems' ? 'System name'
    : activeTab === 'subsystems' ? 'Subsystem name'
      : 'Health Condition';

  return (
    <div className="page-stack">
      <PageHeader title="Control Systems Masters" eyebrow="ADMINISTRATION" description="Manage approved systems, parent-linked subsystems, and health condition values used by inventory validation." />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}

      <section className="panel">
        <div className="master-tabs" role="tablist" aria-label="Master data type">
          {TABS.map((tab) => (
            <button
              className={`button ${activeTab === tab.id ? 'button--primary' : 'button--outline'}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              key={tab.id}
              onClick={() => { setActiveTab(tab.id); resetForm(); setError(''); setMessage(''); }}
            >{tab.label}</button>
          ))}
        </div>
        <div className="panel__heading">
          <div><h2>{editing ? `Edit ${nameLabel}` : `Add ${nameLabel}`}</h2><p>New records and changed names remain pending until an administrator approves them.</p></div>
        </div>
        {canManageTab && <form className="form-grid" onSubmit={save}>
          {activeTab === 'systems' ? <>
            <label className="field">System / facility code<input value={form.systemCode} maxLength="40" onChange={(event) => setForm({ ...form, systemCode: event.target.value })} required /></label>
            <label className="field">System / facility category<input value={form.systemCategory} maxLength="120" onChange={(event) => setForm({ ...form, systemCategory: event.target.value })} /></label>
            <label className="field">System description<input value={form.description} maxLength="240" onChange={(event) => setForm({ ...form, description: event.target.value, name: event.target.value })} required /></label>
            <label className="field">Stage ID<input value={form.stageId} onChange={(event) => setForm({ ...form, stageId: event.target.value })} /></label>
            <label className="field">User ID<input value={form.userId} onChange={(event) => setForm({ ...form, userId: event.target.value })} /></label>
            <label className="field">Registration status<input value={form.regStatus} onChange={(event) => setForm({ ...form, regStatus: event.target.value })} /></label>
            <label className="field">Registration time<input type="datetime-local" value={form.regTime} onChange={(event) => setForm({ ...form, regTime: event.target.value })} /></label>
          </> : <label className="field">{nameLabel}<input value={form.name} maxLength="120" onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>}
          {activeTab === 'subsystems' && (
            <label className="field">Parent System
              <select value={form.system} onChange={(event) => setForm({ ...form, system: event.target.value })} required>
                <option value="">Select a System</option>
                {systems.map((system) => <option key={system._id} value={system._id}>{system.name} ({system.approvalStatus})</option>)}
              </select>
            </label>
          )}
          <div className="form-actions field--wide">
            <button className="button button--primary" type="submit" disabled={saving}>{editing ? 'Save changes' : 'Add master record'}</button>
            {editing && <button className="button button--outline" type="button" onClick={resetForm} disabled={saving}>Cancel edit</button>}
          </div>
        </form>}
      </section>

      <section className="panel">
        <div className="panel__heading"><div><h2>{TABS.find(({ id }) => id === activeTab)?.label}</h2><p>Only active, approved records are used to validate inventory uploads.</p></div></div>
        <div className="table-scroll"><table className="records-table">
          <thead><tr>
            {activeTab === 'systems' ? <><th>System code</th><th>Description</th><th>Stage ID</th><th>User ID</th><th>Registration status</th><th>Registration time</th></> : <th>Name</th>}
            {activeTab === 'subsystems' && <th>Parent System</th>}
            <th>Approval / active status</th><th>Approved by</th>{canManage && <th>Actions</th>}
          </tr></thead>
          <tbody>{records.length ? records.map((record) => (
            <tr key={record._id}>
              {activeTab === 'systems' ? <>
                <td><button type="button" className="generic-cell" disabled={!canManageTab} onClick={() => editRecord(record)}>{record.systemCode || '—'}</button></td>
                <td><button type="button" className="generic-cell" disabled={!canManageTab} onClick={() => editRecord(record)}>{record.description || record.name}</button></td>
                <td><button type="button" className="generic-cell" disabled={!canManageTab} onClick={() => editRecord(record)}>{record.stageId || '—'}</button></td>
                <td><button type="button" className="generic-cell" disabled={!canManageTab} onClick={() => editRecord(record)}>{record.userId || '—'}</button></td>
                <td><button type="button" className="generic-cell" disabled={!canManageTab} onClick={() => editRecord(record)}>{record.regStatus || '—'}</button></td>
                <td><button type="button" className="generic-cell" disabled={!canManageTab} onClick={() => editRecord(record)}>{record.regTime ? new Date(record.regTime).toLocaleString('en-IN') : record.createdAt ? new Date(record.createdAt).toLocaleString('en-IN') : '—'}</button></td>
              </> : <td><button type="button" className="generic-cell" disabled={!canManageTab} onClick={() => editRecord(record)}>{record.name}</button></td>}
              {activeTab === 'subsystems' && <td><button type="button" className="generic-cell" disabled={!canManageTab} onClick={() => editRecord(record)}>{record.system?.name || '—'}</button></td>}
              <td><Status record={record} /></td>
              <td>{record.approvedBy?.name || '—'}</td>
              {canManageTab && <td><div className="form-actions">
                <button className="button button--outline" type="button" onClick={() => editRecord(record)} disabled={saving}>Edit</button>
                {user?.role === 'Administrative' && record.approvalStatus !== 'approved' && record.isActive && (
                  <button className="button button--primary" type="button" onClick={() => approve(record)} disabled={saving}>Approve</button>
                )}
                <button className="button button--outline" type="button" onClick={() => updateStatus(record, { isActive: !record.isActive }, `${record.name} ${record.isActive ? 'deactivated' : 'activated'}.`)} disabled={saving}>
                  {record.isActive ? 'Deactivate' : 'Activate'}
                </button>
                {activeTab !== 'healthConditions' && <button className="button button--outline" type="button" onClick={() => deleteRecord(record)} disabled={saving}>Delete</button>}
              </div></td>}
            </tr>
          )) : <tr><td colSpan={(activeTab === 'systems' ? 8 : activeTab === 'subsystems' ? 4 : 3) + (canManageTab ? 1 : 0)}>No master records have been configured.</td></tr>}</tbody>
        </table></div>
      </section>
    </div>
  );
}
