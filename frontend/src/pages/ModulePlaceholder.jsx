import { ArrowLeft, Construction } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

const MODULES = {
  '/inventory-master': ['Inventory Master', 'Inventory record management is not part of this phase.'],
  '/receipts': ['Receipts', 'Receipt requests and approvals will be available in a future phase.'],
  '/issues': ['Issues', 'Issue requests and approvals will be available in a future phase.'],
  '/stock-transfers': ['Stock Transfers', 'Stock transfer workflows will be available in a future phase.'],
};

export default function ModulePlaceholder() {
  const { pathname } = useLocation();
  const [title, description] = MODULES[pathname] || ['Module', 'This module is not available yet.'];
  return (
    <section className="panel placeholder-panel">
      <span className="placeholder-icon"><Construction size={23} /></span>
      <div className="eyebrow">FUTURE MODULE</div>
      <h1>{title}</h1>
      <p>{description}</p>
      <Link to="/" className="button button--outline"><ArrowLeft size={16} /> Return to dashboard</Link>
    </section>
  );
}
