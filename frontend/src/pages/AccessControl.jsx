import { useEffect, useState } from 'react';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { usePermission } from '../hooks/usePermission.js';
import { accessControlService } from '../services/accessControlService.js';

const ROLE_NAMES = ['Administrative', 'Supervisor', 'Engineer', 'Approver', 'Read-only/Auditor'];
const ROLE_LABELS = {
  Engineer: 'Engineer / Custodian',
  'Read-only/Auditor': 'Read-only / Auditor',
};
const EMPTY_USER = {
  userId: '',
  username: '',
  name: '',
  email: '',
  password: '',
  role: 'Read-only/Auditor',
  department: '',
  employeeId: '',
  designation: '',
  phone: '',
  assignedSystems: [],
  assignedSubSystems: [],
  isActive: true,
};

function optionLabel(role) {
  return ROLE_LABELS[role] || role;
}

function selectedValues(event) {
  return Array.from(event.target.selectedOptions, (option) => option.value);
}

export default function AccessControl() {
  const { user: currentUser } = useAuth();
  const canManagePermissions = usePermission('permissions.manage');
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [userOptions, setUserOptions] = useState({ departments: [], systems: [], roles: ROLE_NAMES });
  const [form, setForm] = useState(EMPTY_USER);
  const [editingId, setEditingId] = useState('');
  const [filterDraft, setFilterDraft] = useState({ search: '', role: '', department: '', system: '' });
  const [filters, setFilters] = useState({ search: '', role: '', department: '', system: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    const [userRecords, options, accessConfiguration] = await Promise.all([
      accessControlService.listUsers(filters),
      accessControlService.getUserOptions(),
      canManagePermissions ? accessControlService.getRoles() : Promise.resolve(null),
    ]);
    setUsers(userRecords);
    setUserOptions(options);
    if (accessConfiguration) {
      setRoles(accessConfiguration.roles);
      setPermissions(accessConfiguration.permissions.map(({ name }) => name));
    }
  }

  useEffect(() => {
    setLoading(true);
    load()
      .catch((requestError) => setError(requestError.response?.data?.message || 'Access control data could not be loaded.'))
      .finally(() => setLoading(false));
  }, [canManagePermissions, filters]);

  function resetForm() {
    setForm(EMPTY_USER);
    setEditingId('');
  }

  function editUser(user) {
    setEditingId(user.id);
    setForm({
      ...EMPTY_USER,
      ...user,
      department: user.department || user.section || '',
      password: '',
      assignedSystems: user.assignedSystems || [],
      assignedSubSystems: user.assignedSubSystems || [],
    });
    setError('');
    setMessage('');
  }

  function setRole(role) {
    setForm((current) => ({
      ...current,
      role,
      ...(['Engineer', 'Approver'].includes(role) ? {} : { assignedSystems: [], assignedSubSystems: [] }),
    }));
  }

  async function saveUser(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const savedUser = editingId
        ? await accessControlService.updateUser(editingId, form)
        : await accessControlService.createUser(form);
      resetForm();
      await load();
      setMessage(editingId ? `Account ${savedUser.userId} updated.` : `Account ${savedUser.userId} created.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'The user account could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(user) {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await accessControlService.updateUser(user.id, { isActive: !user.isActive });
      await load();
      setMessage(`Account ${user.userId} ${user.isActive ? 'deactivated' : 'activated'}.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'The account status could not be updated.');
    } finally {
      setSaving(false);
    }
  }

  async function saveRole(role) {
    setSaving(true);
    setError('');
    try {
      await accessControlService.updateRole(role.name, role.permissions);
      await load();
      setMessage(`${optionLabel(role.name)} permissions updated.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Role permissions could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  function togglePermission(roleName, permission) {
    setRoles((current) => current.map((role) => role.name !== roleName ? role : {
      ...role,
      permissions: role.permissions.includes(permission)
        ? role.permissions.filter((entry) => entry !== permission)
        : [...role.permissions, permission],
    }));
  }

  function applyFilters(event) {
    event.preventDefault();
    setFilters({ ...filterDraft });
  }

  function changeSystems(event) {
    const assignedSystems = selectedValues(event);
    const availableSubSystems = new Set(userOptions.systems
      .filter((system) => assignedSystems.includes(system.name))
      .flatMap((system) => system.subsystems));
    setForm((current) => ({
      ...current,
      assignedSystems,
      assignedSubSystems: current.assignedSubSystems.filter((subsystem) => availableSubSystems.has(subsystem)),
    }));
  }

  const systemNames = [...new Set([
    ...userOptions.systems.map((system) => system.name),
    ...form.assignedSystems,
  ])].sort();
  const subsystemNames = [...new Set([
    ...userOptions.systems
      .filter((system) => form.assignedSystems.includes(system.name))
      .flatMap((system) => system.subsystems),
    ...form.assignedSubSystems,
  ])].sort();
  const isEditingSelf = editingId && editingId === currentUser?.id;

  if (loading) return <Loading label="Loading access control…" />;

  return (
    <div className="page-stack">
      <PageHeader title="User Management" eyebrow="ADMINISTRATION" description="Manage database-backed accounts, roles, and system assignments." />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}

      <section className="panel">
        <div className="panel__heading">
          <div>
            <h2>{editingId ? 'Edit User' : 'Add User'}</h2>
            <p>{editingId ? 'Leave the password empty to keep the current password.' : 'Passwords are hashed by the server before storage.'}</p>
          </div>
        </div>
        <form className="form-grid" onSubmit={saveUser}>
          <label className="field">User ID<input value={form.userId} onChange={(event) => setForm({ ...form, userId: event.target.value })} placeholder="Blank generates an ID from the selected role" /></label>
          <label className="field">Name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
          <label className="field">Username<input value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} placeholder="Defaults to User ID" /></label>
          <label className="field">Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label>
          <label className="field">{editingId ? 'Reset password (optional)' : 'Initial password'}<input type="password" autoComplete="new-password" minLength="12" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required={!editingId} /></label>
          <label className="field">Role<select value={form.role} disabled={Boolean(isEditingSelf)} onChange={(event) => setRole(event.target.value)}>{(userOptions.roles || ROLE_NAMES).map((role) => <option key={role} value={role}>{optionLabel(role)}</option>)}</select></label>
          <label className="field">Department<input list="user-departments" value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} /><datalist id="user-departments">{userOptions.departments.map((department) => <option key={department} value={department} />)}</datalist></label>
          <label className="field">Employee ID<input value={form.employeeId || ''} onChange={(event) => setForm({ ...form, employeeId: event.target.value })} /></label>
          <label className="field">Designation<input value={form.designation || ''} onChange={(event) => setForm({ ...form, designation: event.target.value })} /></label>
          <label className="field">Phone<input type="tel" value={form.phone || ''} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
          <label className="field">Assigned systems<select multiple size="4" value={form.assignedSystems} disabled={!['Engineer', 'Approver'].includes(form.role)} onChange={changeSystems}>{systemNames.map((system) => <option key={system} value={system}>{system}</option>)}</select></label>
          <label className="field">Assigned subsystems<select multiple size="4" value={form.assignedSubSystems} disabled={!['Engineer', 'Approver'].includes(form.role) || !form.assignedSystems.length} onChange={(event) => setForm({ ...form, assignedSubSystems: selectedValues(event) })}>{subsystemNames.map((subsystem) => <option key={subsystem} value={subsystem}>{subsystem}</option>)}</select></label>
          {editingId && <label className="field"><span>Account status</span><span><input type="checkbox" checked={form.isActive} disabled={Boolean(isEditingSelf)} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} /> Active</span></label>}
          <div className="form-actions field--wide">
            <button className="button button--primary" type="submit" disabled={saving}>{editingId ? 'Save changes' : 'Create account'}</button>
            {editingId && <button className="button button--outline" type="button" onClick={resetForm} disabled={saving}>Cancel edit</button>}
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel__heading"><div><h2>User Accounts</h2><p>Search and filter live user records stored in MongoDB.</p></div></div>
        <form className="form-grid" onSubmit={applyFilters}>
          <label className="field">Search User ID, name or role<input value={filterDraft.search} onChange={(event) => setFilterDraft({ ...filterDraft, search: event.target.value })} /></label>
          <label className="field">Role<select value={filterDraft.role} onChange={(event) => setFilterDraft({ ...filterDraft, role: event.target.value })}><option value="">All roles</option>{(userOptions.roles || ROLE_NAMES).map((role) => <option key={role} value={role}>{optionLabel(role)}</option>)}</select></label>
          <label className="field">Department<select value={filterDraft.department} onChange={(event) => setFilterDraft({ ...filterDraft, department: event.target.value })}><option value="">All departments</option>{userOptions.departments.map((department) => <option key={department} value={department}>{department}</option>)}</select></label>
          <label className="field">System<select value={filterDraft.system} onChange={(event) => setFilterDraft({ ...filterDraft, system: event.target.value })}><option value="">All systems</option>{userOptions.systems.map(({ name }) => <option key={name} value={name}>{name}</option>)}</select></label>
          <div className="form-actions field--wide">
            <button className="button button--primary" type="submit">Search</button>
            <button className="button button--outline" type="button" onClick={() => {
              const emptyFilters = { search: '', role: '', department: '', system: '' };
              setFilterDraft(emptyFilters);
              setFilters(emptyFilters);
            }}>Clear filters</button>
          </div>
        </form>
        <div className="table-scroll"><table className="records-table">
          <thead><tr><th>User ID</th><th>Name</th><th>Username</th><th>Role</th><th>Department</th><th>Designation</th><th>Assigned systems</th><th>Assigned subsystems</th><th>Email</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{users.length ? users.map((user) => (
            <tr key={user.id}>
              <td>{user.userId}</td>
              <td>{user.name}</td>
              <td>{user.username}</td>
              <td>{optionLabel(user.role)}</td>
              <td>{user.department || user.section || '—'}</td>
              <td>{user.designation || '—'}</td>
              <td>{user.assignedSystems.join(', ') || '—'}</td>
              <td>{user.assignedSubSystems.join(', ') || '—'}</td>
              <td>{user.email}</td>
              <td>{user.isActive ? 'Active' : 'Inactive'}</td>
              <td>
                <div className="form-actions">
                  <button className="button button--outline" type="button" onClick={() => editUser(user)} disabled={saving}>Edit</button>
                  <button className="button button--outline" type="button" onClick={() => toggleActive(user)} disabled={saving || user.id === currentUser?.id}>{user.isActive ? 'Deactivate' : 'Activate'}</button>
                </div>
              </td>
            </tr>
          )) : <tr><td colSpan="11">No user records match these filters.</td></tr>}</tbody>
        </table></div>
      </section>

      {canManagePermissions && (
        <section className="panel">
          <div className="panel__heading"><div><h2>Role Permissions</h2><p>Permission changes are audited and enforced by the backend immediately.</p></div></div>
          {roles.map((role) => (
            <details className="panel" key={role.name}>
              <summary>{optionLabel(role.name)}</summary>
              <div className="form-grid">
                {permissions.map((permission) => (
                  <label className="field" key={permission}>
                    <span><input type="checkbox" checked={role.permissions.includes(permission)} onChange={() => togglePermission(role.name, permission)} /> {permission}</span>
                  </label>
                ))}
                <div className="form-actions field--wide"><button className="button button--primary" type="button" onClick={() => saveRole(role)} disabled={saving}>Save permissions</button></div>
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
