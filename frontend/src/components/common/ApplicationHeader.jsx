import { LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth.js';
import BrandLogo from './BrandLogo.jsx';

export function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const formatted = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  return <time dateTime={now.toISOString()}>{formatted}</time>;
}

export default function ApplicationHeader({ variant = 'app' }) {
  const { user, logout } = useAuth();
  return (
    <header className={`app-header ${variant === 'login' ? 'login-header' : ''}`}>
      <BrandLogo />
      <div className={variant === 'login' ? 'login-header__title' : 'brand-title'}>
        <strong>Digital Spare and Consumables Management System</strong>
        <span>DSCMS</span>
      </div>
      <div className="header-account">
        <div className="institution">
          <strong>LSSF-SHAR</strong>
          <span>SDSC SHAR</span>
          <Clock />
        </div>
        {user && (
          <div className="account-controls">
            <span className="account-name">{user.name}<small>{user.role}</small></span>
            <button className="button button--quiet" type="button" onClick={logout} aria-label="Log out">
              <LogOut size={16} /> <span>Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
