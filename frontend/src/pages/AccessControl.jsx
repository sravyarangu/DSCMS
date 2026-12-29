import { useEffect, useState } from 'react';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { usePermission } from '../hooks/usePermission.js';
import { accessControlService } from '../services/accessControlService.js';

const EMPTY_USER = { userId: '', name: '', email: '', password: '', role: 'Read-only/Auditor', section: '' };
const ROLE_NAMES = ['Administrative', 'Engineer', 'Supervisor', 'Read-only/Auditor'];

export default function AccessControl() {
  const canManagePermissions = usePermission('permissions.manage');
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [form, setForm] = useState(EMPTY_USER);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    const [userRecords, accessConfiguration] = await Promise.all([
      accessControlService.listUsers(),
      canManagePermissions ? accessControlService.getRoles() : Promise.resolve(null),
    ]);
    setUsers(userRecords);
    if (accessConfiguration) {
      setRoles(accessConfiguration.roles);
      setPermissions(accessConfiguration.permissions.map(({ name }) => name));
    }
  }

  useEffect(() => {
    load()
      .catch((requestError) => setError(requestError.response?.data?.message || 'Access control data could not be loaded.'))
      .finally(() => setLoading(false));
  }, [canManagePermissions]);

  async function createUser(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await accessControlService.createUser(form);
      setForm(EMPTY_USER);
      await load();
      setMessage('User account created.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'The user account could not be created.');
    } finally {
      setSaving(false);
    }
  }

  async function saveUser(user) {
    setSaving(true);
    setError('');
    try {
      await accessControlService.updateUser(user.id, { role: user.role, isActive: user.isActive, section: user.section });
      await load();
      setMessage(`Account ${user.userId} updated.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'The account could not be updated.');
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
      setMessage(`${role.name} permissions updated.`);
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

  if (loading) return <Loading label="Loading access control…" />;

  return (
    <div className="page-stack">
      <PageHeader title="Access Control" eyebrow="ADMINISTRATION" description="Manage user accounts and role permissions." />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}

      <section className="panel">
        <div className="panel__heading"><div><h2>Create User</h2><p>Passwords are hashed by the server before storage.</p></div></div>
        <form className="form-grid" onSubmit={createUser}>
          <label className="field">User ID<input value={form.userId} onChange={(event) => setForm({ ...form, userId: event.target.value })} required /></label>
          <label className="field">Name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
          <label className="field">Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label>
          <label className="field">Temporary password<input type="password" autoComplete="new-password" minLength="12" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required /></label>
          <label className="field">Role<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>{ROLE_NAMES.map((role) => <option key={role}>{role}</option>)}</select></label>
          <label className="field">Section<input value={form.section} onChange={(event) => setForm({ ...form, section: event.target.value })} /></label>
          <div className="form-actions field--wide"><button className="button button--primary" type="submit" disabled={saving}>Create account</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel__heading"><div><h2>User Accounts</h2><p>Role and account-status changes take effect on the next authenticated API request.</p></div></div>
        <div className="table-scroll"><table className="records-table">
          <thead><tr><th>User</th><th>Email</th><th>Section</th><th>Role</th><th>Active</th><th>Action</th></tr></thead>
          <tbody>{users.map((user) => (
            <UserRow key={user.id} user={user} saving={saving} onSave={saveUser} />
          ))}</tbody>
        </table></div>
      </section>

      {canManagePermissions && (
        <section className="panel">
          <div className="panel__heading"><div><h2>Role Permissions</h2><p>Permission changes are audited and enforced by the backend immediately.</p></div></div>
          {roles.map((role) => (
            <details className="panel" key={role.name}>
              <summary>{role.name}</summary>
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

function UserRow({ user, saving, onSave }) {
  const [draft, setDraft] = useState(user);
  useEffect(() => setDraft(user), [user]);
  return (
    <tr>
      <td>{user.userId} — {user.name}</td>
      <td>{user.email}</td>
      <td><input aria-label={`Section for ${user.userId}`} value={draft.section || ''} onChange={(event) => setDraft({ ...draft, section: event.target.value })} /></td>
      <td><select aria-label={`Role for ${user.userId}`} value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value })}>{ROLE_NAMES.map((role) => <option key={role}>{role}</option>)}</select></td>
      <td><input aria-label={`Active status for ${user.userId}`} type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} /></td>
      <td><button className="button button--outline" type="button" onClick={() => onSave(draft)} disabled={saving}>Save</button></td>
    </tr>
  );
}
