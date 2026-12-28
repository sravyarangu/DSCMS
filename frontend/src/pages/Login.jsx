import { Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import Loading from '../components/common/Loading.jsx';
import { Clock } from '../components/common/AppHeader.jsx';
import BrandLogo from '../components/common/BrandLogo.jsx';

export default function Login() {
  const { user, loading: sessionLoading, login } = useAuth();
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  if (sessionLoading) return <Loading fullPage label="Loading DSCMS…" />;
  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!userId.trim() || !password) {
      setError('Enter both your User ID and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login({ userId: userId.trim(), password });
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to sign in. Check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <header className="login-header">
        <BrandLogo />
        <div className="login-header__title"><strong>Digital Spares &amp; Component Management System</strong><span>DSCMS</span></div>
        <div className="institution"><strong>LSSF-SHAR</strong><Clock /></div>
      </header>
      <main className="login-main">
        <section className="login-card">
          <div className="login-card__eyebrow">INTERNAL ACCESS</div>
          <h1>Welcome back</h1>
          <p className="muted">Sign in with your DSCMS account to continue.</p>
          <form onSubmit={handleSubmit} noValidate>
            <label htmlFor="userId">User ID</label>
            <div className="input-wrap"><UserRound size={17} aria-hidden="true" /><input autoComplete="username" id="userId" value={userId} onChange={(event) => setUserId(event.target.value)} placeholder="Enter your User ID" /></div>
            <label htmlFor="password">Password</label>
            <div className="input-wrap"><LockKeyhole size={17} aria-hidden="true" /><input autoComplete="current-password" id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="forgot-row"><Link to="/forgot-password">Forgot password?</Link></div>
            <button className="button button--primary login-submit" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <p className="login-card__footnote">Access is limited to authorized personnel.</p>
        </section>
      </main>
    </div>
  );
}
