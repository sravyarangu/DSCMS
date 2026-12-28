import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../services/authService.js';
import BrandLogo from '../components/common/BrandLogo.jsx';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!email.trim()) return setError('Enter the email address associated with your account.');
    setLoading(true);
    try {
      setMessage(await authService.requestPasswordReset(email.trim()));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to request a reset email.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFormShell title="Reset your password" description="Enter your account email. If password reset email is configured, we’ll send a secure link.">
      <form onSubmit={handleSubmit}>
        <label htmlFor="email">Email address</label>
        <input className="text-input" id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="form-success" role="status">{message}</p>}
        <button className="button button--primary login-submit" disabled={loading}>{loading ? 'Sending…' : 'Send reset link'}</button>
      </form>
      <Link className="back-link" to="/login">Back to sign in</Link>
    </AuthFormShell>
  );
}

export function AuthFormShell({ title, description, children }) {
  return (
    <div className="login-page">
      <header className="login-header"><BrandLogo /><div className="login-header__title"><strong>Digital Spares &amp; Component Management System</strong><span>DSCMS</span></div><div className="institution"><strong>LSSF-SHAR</strong></div></header>
      <main className="login-main"><section className="login-card"><div className="login-card__eyebrow">ACCOUNT RECOVERY</div><h1>{title}</h1><p className="muted">{description}</p>{children}</section></main>
    </div>
  );
}
