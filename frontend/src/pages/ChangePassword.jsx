import { useState } from 'react';
import ErrorState from '../components/common/ErrorState.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { authService } from '../services/authService.js';

function isStrongPassword(password) {
  return password.length >= 12
    && password.length <= 128
    && /[a-z]/.test(password)
    && /[A-Z]/.test(password)
    && /\d/.test(password)
    && /[^A-Za-z0-9]/.test(password);
}

export default function ChangePassword() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!currentPassword || !newPassword || !confirmNewPassword) {
      setError('Complete all password fields.');
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setError('Use 12–128 characters with uppercase, lowercase, a number, and a symbol.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password confirmation does not match.');
      return;
    }
    setSaving(true);
    try {
      setMessage(await authService.changePassword({ currentPassword, newPassword, confirmNewPassword }));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Password could not be changed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader title="Change Password" eyebrow="ACCOUNT SECURITY" description="Change your password without ending your current session." />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}
      <section className="panel">
        <form className="form-grid" onSubmit={submit}>
          <label className="field">User ID<input value={user?.userId || ''} readOnly /></label>
          <label className="field">Current Password<input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
          <label className="field">New Password<input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /><small className="field-hint">At least 12 characters with uppercase, lowercase, a number, and a symbol.</small></label>
          <label className="field">Confirm New Password<input type="password" autoComplete="new-password" value={confirmNewPassword} onChange={(event) => setConfirmNewPassword(event.target.value)} required /></label>
          <div className="form-actions field--wide"><button className="button button--primary" type="submit" disabled={saving}>{saving ? 'Updating…' : 'Change password'}</button></div>
        </form>
      </section>
    </div>
  );
}
