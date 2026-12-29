import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import InventoryPieChart from '../components/dashboard/InventoryPieChart.jsx';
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
    setLoading(true);
    setError('');
    dashboardService.getSectionDistribution(selectedSection || undefined)
      .then((response) => { if (active) setData(response); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Inventory distribution could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedSection]);

  const sections = data?.sections || [];

  return (
    <div className="page-stack">
      <PageHeader
        title="Stock"
        eyebrow="FUNCTIONS"
        description="Explore item distribution by section and system."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Functions' }, { label: 'Stock' }]}
      />
      <div className="breadcrumb">
        <button type="button" onClick={() => setSelectedSection('')} className={!selectedSection ? 'is-current' : ''}>Sections</button>
        {selectedSection && <><ChevronRight size={15} /><span className="is-current">{selectedSection}</span></>}
      </div>
      {error && <ErrorState message={error} onRetry={() => window.location.reload()} />}
      {loading ? <Loading label="Loading inventory distribution…" /> : !error && (
        selectedSection ? (
          <>
            <button className="button button--quiet back-button" type="button" onClick={() => setSelectedSection('')}><ArrowLeft size={16} /> All sections</button>
            <InventoryPieChart title={`${selectedSection} systems`} hint="Item counts and share within this section" entries={data?.entries || []} />
            {!!data?.entries?.length && <div className="system-list">{data.entries.map((entry) => <div className="system-row" key={entry.name}><span>{entry.name}</span><strong>{entry.itemCount}</strong><small>{entry.percentage}% of section</small></div>)}</div>}
            <div className="alert alert--info">System, location and component-level inventory navigation is prepared for the next implementation phase.</div>
          </>
        ) : (
          sections.length === 0 || sections.every((section) => section.itemCount === 0) ? (
            <section className="panel"><EmptyState title="No inventory records" message="Section and system distribution will appear here when inventory records are available." /></section>
          ) : (
            <div className="section-grid">
              {sections.filter((section) => section.itemCount > 0).map((entry) => {
                const section = entry.name;
                return <article className="section-card" key={section}>
                <span className="section-card__eyebrow">SECTION</span>
                <strong>{section}</strong>
                <span className="section-card__count">{entry.itemCount} items · {entry.percentage}% of inventory</span>
                <InventoryPieChart title="System distribution" hint="Item share within this section" entries={entry.entries || []} />
                <button className="section-card__action" type="button" onClick={() => setSelectedSection(section)}>View systems <ChevronRight size={15} /></button>
              </article>;
              })}
            </div>
          )
        )
      )}
    </div>
  );
}
