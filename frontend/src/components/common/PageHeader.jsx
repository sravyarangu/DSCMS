import Breadcrumbs from './Breadcrumbs.jsx';

export default function PageHeader({ title, description, breadcrumbs, eyebrow, actions }) {
  return (
    <header className="page-heading">
      <div>
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-heading__actions">{actions}</div>}
    </header>
  );
}
