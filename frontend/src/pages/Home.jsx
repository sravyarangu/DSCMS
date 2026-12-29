import { Activity, AlertTriangle, Boxes, CircleCheckBig, ClipboardCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import InventoryPieChart from '../components/dashboard/InventoryPieChart.jsx';
import QuickActionCard from '../components/dashboard/QuickActionCard.jsx';
import RecentTransactions from '../components/dashboard/RecentTransactions.jsx';
import StatCard from '../components/dashboard/StatCard.jsx';
import { dashboardService } from '../services/dashboardService.js';
import { formatNumber } from '../utils/formatters.js';

export default function Home() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      dashboardService.getSummary(),
      dashboardService.getInventoryDistribution(),
      dashboardService.getRecentTransactions(),
    ]).then(([summary, distribution, transactions]) => {
      if (active) setData({ summary, distribution: distribution.entries, transactions });
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Dashboard data could not be loaded.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <Loading label="Loading dashboard…" />;
  if (error) return <div className="page-stack"><ErrorState message={error} onRetry={() => window.location.reload()} /></div>;

  const { summary, distribution, transactions } = data;
  return (
    <div className="page-stack">
      <PageHeader
        title="Home"
        eyebrow="OVERVIEW"
        description="A current view of inventory and stock activity."
        breadcrumbs={[{ label: 'Home' }]}
        actions={<Link className="button button--outline" to="/inventory"><Boxes size={16} /> Stock</Link>}
      />
      {summary.totalInventoryItems === 0 ? (
        <section className="panel">
          <EmptyState title="No inventory records" message="Inventory summary and distribution will appear here when records are available." />
        </section>
      ) : (
        <>
          <section className="stats-grid" aria-label="Inventory summary">
            <StatCard label="Total inventory items" value={formatNumber(summary.totalInventoryItems)} note="Recorded items" icon={Boxes} />
            <StatCard label="Available stock" value={formatNumber(summary.availableStock)} note="Spare &amp; consumable units" icon={CircleCheckBig} />
            <StatCard label="Pending approvals" value={formatNumber(summary.pendingApprovals)} note="Awaiting review" icon={ClipboardCheck} />
            <StatCard label="Reorder alerts" value={formatNumber(summary.reorderAlerts)} note="At or below reorder level" icon={AlertTriangle} />
          </section>
          <InventoryPieChart title="Inventory by section" hint="Share of recorded items across sections" entries={distribution} />
        </>
      )}
      <section className="panel">
        <div className="panel__heading"><div><h2>Functions</h2><p>Open a workspace or view a module status.</p></div></div>
        <div className="quick-actions">
          <QuickActionCard to="/functions/purchase-order" title="Purchase Order" description="View module status" icon={ClipboardCheck} />
          <QuickActionCard to="/functions/receipt-of-items" title="Receipt of Items" description="View module status" icon={CircleCheckBig} />
          <QuickActionCard to="/functions/item-request" title="Item Request" description="View module status" icon={ClipboardCheck} />
          <QuickActionCard to="/inventory" title="Stock" description="View inventory distribution" icon={Activity} />
        </div>
      </section>
      {transactions.length ? <RecentTransactions transactions={transactions} /> : <section className="panel"><div className="panel__heading"><div><h2>Recent activity</h2><p>Latest stock movements recorded in the system</p></div></div><EmptyState title="No recent transactions" message="Recorded receipts, issues and transfers will appear here." /></section>}
    </div>
  );
}
