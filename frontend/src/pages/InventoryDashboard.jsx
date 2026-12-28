import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import InventoryPieChart from '../components/dashboard/InventoryPieChart.jsx';
import Loading from '../components/common/Loading.jsx';
import { dashboardService } from '../services/dashboardService.js';

const SECTIONS = ['Process', 'Instrumentation', 'Control System'];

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

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">INVENTORY</div>
          <h1>Inventory dashboard</h1>
          <p>Explore item distribution by section and system.</p>
        </div>
      </div>
      <div className="breadcrumb">
        <button type="button" onClick={() => setSelectedSection('')} className={!selectedSection ? 'is-current' : ''}>Sections</button>
        {selectedSection && <><ChevronRight size={15} /><span className="is-current">{selectedSection}</span></>}
      </div>
      {error && <div className="alert alert--error" role="alert">{error}</div>}
      {loading ? <Loading label="Loading inventory distribution…" /> : !error && (
        selectedSection ? (
          <>
            <button className="button button--quiet back-button" type="button" onClick={() => setSelectedSection('')}><ArrowLeft size={16} /> All sections</button>
            <InventoryPieChart title={`${selectedSection} systems`} hint="Item counts and share within this section" entries={data?.entries || []} />
            {!!data?.entries?.length && <div className="system-list">{data.entries.map((entry) => <div className="system-row" key={entry.name}><span>{entry.name}</span><strong>{entry.itemCount}</strong><small>{entry.percentage}% of section</small></div>)}</div>}
            <div className="alert alert--info">System, location and component-level inventory navigation is prepared for the next implementation phase.</div>
          </>
        ) : (
          <div className="section-grid">
            {SECTIONS.map((section) => {
              const entry = data?.sections?.find((value) => value.name === section);
              return <article className="section-card" key={section}>
                <span className="section-card__eyebrow">SECTION</span>
                <strong>{section}</strong>
                <span className="section-card__count">{entry?.itemCount ?? 0} items · {entry?.percentage ?? 0}% of inventory</span>
                <InventoryPieChart title="System distribution" hint="Item share within this section" entries={entry?.entries || []} />
                <button className="section-card__action" type="button" onClick={() => setSelectedSection(section)}>View systems <ChevronRight size={15} /></button>
              </article>;
            })}
          </div>
        )
      )}
    </div>
  );
}
