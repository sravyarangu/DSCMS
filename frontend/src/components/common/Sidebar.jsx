import { Boxes, ClipboardList, Home, PackageCheck, Repeat2, Truck } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const links = [
  { to: '/', label: 'Dashboard', icon: Home, end: true },
  { to: '/inventory', label: 'Inventory Dashboard', icon: Boxes },
  { to: '/inventory-master', label: 'Inventory Master', icon: ClipboardList },
  { to: '/receipts', label: 'Receipts', icon: PackageCheck },
  { to: '/issues', label: 'Issues', icon: Truck },
  { to: '/stock-transfers', label: 'Stock Transfers', icon: Repeat2 },
];

export default function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Main navigation">
      <p className="sidebar__label">WORKSPACE</p>
      <nav>
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
