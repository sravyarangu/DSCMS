import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { MAIN_NAVIGATION } from '../../config/navigation.js';
import { useAuth } from '../../hooks/useAuth.js';

export default function Sidebar() {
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
    <aside className="sidebar" aria-label="Main navigation">
      <nav>
        {visibleNavigation.map(({ path, label, icon: Icon, children }) => (
          <div className="nav-section" key={label}>
            {children ? (
              <>
                <button
                  type="button"
                  className={`nav-link nav-link--group ${activeGroup === label ? 'is-active' : ''}`}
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
                className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            )}
          </div>
        ))}
      </nav>
    </aside>
  );
}
