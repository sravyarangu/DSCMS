import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { MAIN_NAVIGATION } from '../../config/navigation.js';
import { useAuth } from '../../hooks/useAuth.js';
import BrandLogo from './BrandLogo.jsx';

export default function Sidebar({ collapsed = false, notificationCount = 0 }) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const hasPermission = (permission) => user?.permissions?.includes(permission);
  const visibleNavigation = MAIN_NAVIGATION
    .map((item) => item.children
      ? { ...item, children: item.children.filter((child) => hasPermission(child.permission)) }
      : item)
    .filter((item) => item.children ? item.children.length > 0 : hasPermission(item.permission));
  const activeGroup = visibleNavigation.find((item) => item.children?.some((child) => child.path === pathname))?.label;
  const [expanded, setExpanded] = useState(activeGroup || '');

  return (
    <aside className={`sidebar${collapsed ? ' sidebar--collapsed' : ''}`} aria-label="Main navigation">
      <div className="sidebar-brand">
        <BrandLogo />
        <div className="sidebar-brand__copy"><strong>SDSC SHAR</strong><span>Satish Dhawan Space Centre</span></div>
      </div>
      <nav className="sidebar-nav">
        {visibleNavigation.map(({ path, label, icon: Icon, children }) => (
          <div className="nav-section" key={label}>
            {children ? (
              <>
                <button
                  type="button"
                  className={`nav-link nav-link--group ${activeGroup === label ? 'is-active' : ''}`}
                  title={collapsed ? label : undefined}
                  aria-label={label}
                  aria-expanded={expanded === label}
                  onClick={() => setExpanded((current) => current === label ? '' : label)}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                  <ChevronDown className="nav-chevron" size={15} aria-hidden="true" />
                </button>
                {expanded === label && (
                  <div className="nav-submenu">
                    {children.map((child) => (
                      <NavLink
                        key={child.path}
                        to={child.path}
                        title={collapsed ? child.label : undefined}
                        aria-label={child.label}
                        className={({ isActive }) => `nav-link nav-link--child ${isActive ? 'is-active' : ''}`}
                      >
                        <span>{child.label}</span>
                      </NavLink>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <NavLink
                to={path}
                end={path === '/'}
                title={collapsed ? label : undefined}
                aria-label={label}
                className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
                {label === 'Notifications' && notificationCount > 0 && <span className="nav-count">{notificationCount > 99 ? '99+' : notificationCount}</span>}
              </NavLink>
            )}
          </div>
        ))}
      </nav>
      <div className="sidebar-footer"><span className="sidebar-footer__mark">SHAR</span><div><strong>SDSC SHAR</strong><small>Satish Dhawan Space Centre</small></div></div>
    </aside>
  );
}
