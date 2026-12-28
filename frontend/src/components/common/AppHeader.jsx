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
  return <time dateTime={now.toISOString()}>{now.toLocaleString()}</time>;
}

export default function AppHeader() {
  const { user, logout } = useAuth();
  return (
    <header className="app-header">
      <BrandLogo />
      <div className="brand-title">
        <strong>Digital Spares &amp; Component Management System</strong>
        <span>DSCMS</span>
      </div>
      <div className="header-account">
        <div className="institution">
          <strong>LSSF-SHAR</strong>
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
