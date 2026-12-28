import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function QuickActionCard({ to, title, description, icon: Icon }) {
  return (
    <Link className="quick-action" to={to}>
      <span className="quick-action__icon"><Icon size={19} aria-hidden="true" /></span>
      <span className="quick-action__copy"><strong>{title}</strong><small>{description}</small></span>
      <ArrowUpRight size={17} aria-hidden="true" />
    </Link>
  );
}
