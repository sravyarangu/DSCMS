import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Breadcrumbs({ items }) {
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      {items.map((item, index) => {
        const current = index === items.length - 1;
        return (
          <span className="breadcrumbs__item" key={`${item.label}-${index}`}>
            {index > 0 && <ChevronRight size={14} aria-hidden="true" />}
            {current || !item.to
              ? <span aria-current={current ? 'page' : undefined}>{item.label}</span>
              : <Link to={item.to}>{item.label}</Link>}
          </span>
        );
      })}
    </nav>
  );
}
