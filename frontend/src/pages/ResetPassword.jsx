import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authService } from '../services/authService.js';
import { AuthFormShell } from './ForgotPassword.jsx';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!token) return setError('This reset link is invalid or incomplete.');
    if (password.length < 12) return setError('Use a password with at least 12 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    setLoading(true);
    try {
      setSuccess(await authService.resetPassword(token, password));
      window.setTimeout(() => navigate('/login', { replace: true }), 1400);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'This reset link is invalid or expired.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFormShell title="Choose a new password" description="Reset links are single-use and expire automatically.">
      <form onSubmit={handleSubmit}>
        <label htmlFor="new-password">New password</label>
        <input className="text-input" id="new-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        <label htmlFor="confirm-password">Confirm password</label>
        <input className="text-input" id="confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
        {error && <p className="form-error" role="alert">{error}</p>}
        {success && <p className="form-success" role="status">{success}</p>}
        <button className="button button--primary login-submit" disabled={loading}>{loading ? 'Updating…' : 'Update password'}</button>
      </form>
      <Link className="back-link" to="/login">Back to sign in</Link>
    </AuthFormShell>
  );
}
