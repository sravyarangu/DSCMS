import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { dashboardService } from '../services/dashboardService.js';

export default function InventoryDashboard() {
  const [selectedSection, setSelectedSection] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    dashboardService.getSectionDistribution(selectedSection || undefined)
      .then((response) => { if (active) setData(response); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Inventory distribution could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedSection]);

  const sections = data?.sections || [];
  return (
    <div className="page-stack">
      <PageHeader title="Inventory Overview" eyebrow="INVENTORY" description="Explore recorded inventory by section, System and Sub System." breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Inventory Overview' }]} actions={<Link className="button button--outline" to="/functions/control-systems/inventory-upload">Import Inventory</Link>} />
      <div className="breadcrumb"><button type="button" onClick={() => setSelectedSection('')} className={!selectedSection ? 'is-current' : ''}>Sections</button>{selectedSection && <><ChevronRight size={15} /><span className="is-current">{selectedSection}</span></>}</div>
      {error && <ErrorState message={error} onRetry={() => window.location.reload()} />}
      {loading ? <Loading label="Loading inventory distribution…" /> : !error && (selectedSection ? (
        <>
          <button className="button button--quiet back-button" type="button" onClick={() => setSelectedSection('')}><ArrowLeft size={16} /> All sections</button>
          {data?.subsystems?.length ? <section className="panel"><div className="panel__heading"><div><h2>{selectedSection}: System and Sub System inventory</h2><p>Counts are based on existing MongoDB inventory records.</p></div></div><div className="table-scroll"><table className="records-table"><thead><tr><th>System</th><th>Sub System</th><th>Inventory items</th></tr></thead><tbody>{data.subsystems.map((entry) => <tr key={`${entry.system}:${entry.subsystem}`}><td>{entry.system}</td><td>{entry.subsystem || '—'}</td><td>{entry.itemCount}</td></tr>)}</tbody></table></div></section> : <section className="panel"><EmptyState title="No inventory records" message={`No ${selectedSection} inventory records are available.`} /></section>}
        </>
      ) : sections.length === 0 || sections.every((section) => section.itemCount === 0) ? (
        <section className="panel"><EmptyState title="No inventory records" message="Section and System distribution will appear here when inventory records are available." /></section>
      ) : (
        <div className="section-grid">{sections.filter((section) => section.itemCount > 0).map((entry) => <article className="section-card" key={entry.name}>
          <span className="section-card__eyebrow">INVENTORY SECTION</span><strong>{entry.name}</strong>
          <span className="section-card__count">{entry.itemCount} items · {entry.percentage}% of inventory · {entry.entries.length} System(s)</span>
          <div className="section-system-preview">{(entry.entries || []).slice(0, 4).map((system) => <div key={system.name}><span>{system.name}</span><strong>{system.itemCount}</strong><span className="section-system-bar"><i style={{ width: `${system.percentage}%` }} /></span></div>)}</div>
          <button className="section-card__action" type="button" onClick={() => setSelectedSection(entry.name)}>Open section details <ChevronRight size={15} /></button>
        </article>)}</div>
      ))}
    </div>
  );
}
