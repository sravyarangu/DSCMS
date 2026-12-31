import { Activity, AlertTriangle, ArrowRight, Boxes, CircleCheckBig, ClipboardCheck, FileText, PackageOpen, ReceiptText, ShoppingCart, UploadCloud, WalletCards } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import InventoryPieChart from '../components/dashboard/InventoryPieChart.jsx';
import StatCard from '../components/dashboard/StatCard.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { dashboardService } from '../services/dashboardService.js';
import { notificationService } from '../services/notificationService.js';
import { formatDate, formatNumber } from '../utils/formatters.js';

const QUICK_ACCESS = [
  { title: 'Inventory Dashboard', description: 'Review stock distribution', to: '/inventory', permission: 'inventory.view', icon: Boxes },
  { title: 'Upload Inventory', description: 'Validate and import workbook', to: '/functions/control-systems/inventory-upload', roles: ['Administrative', 'Supervisor'], icon: UploadCloud },
  { title: 'New Purchase Order', description: 'Create a procurement record', to: '/functions/purchase-order', permission: 'purchaseOrder.create', icon: ShoppingCart },
  { title: 'New Reports', description: 'Generate database reports', to: '/reports/items', permission: 'reports.view', icon: FileText },
  { title: 'Vendor Master', description: 'Import vendor records', to: '/generics/vendors', permission: 'users.manage', icon: WalletCards },
  { title: 'Currency Master', description: 'Manage approved currencies', to: '/generics/country-currency', permission: 'users.manage', icon: ReceiptText },
];

function SpaceIllustration() {
  return <svg className="space-illustration" viewBox="0 0 430 210" aria-hidden="true" focusable="false">
    <defs><linearGradient id="earthFill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#78b5ce" stopOpacity=".56" /><stop offset="1" stopColor="#327394" stopOpacity=".12" /></linearGradient></defs>
    <circle cx="332" cy="100" r="73" fill="none" stroke="#9ac9dd" strokeOpacity=".22" />
    <circle cx="332" cy="100" r="57" fill="none" stroke="#9ac9dd" strokeOpacity=".18" />
    <path d="M20 197c74-55 150-81 230-73 60 6 105 25 160 64v22H20z" fill="url(#earthFill)" />
    <path d="M15 190c72-48 148-67 232-58 63 7 114 30 162 63" fill="none" stroke="#a4d4e7" strokeOpacity=".6" strokeWidth="2" />
    <g fill="#d8eaf2"><circle cx="54" cy="45" r="1.7" /><circle cx="112" cy="28" r="1.2" /><circle cx="188" cy="63" r="1.4" /><circle cx="279" cy="22" r="1.5" /><circle cx="386" cy="50" r="1.2" /><circle cx="227" cy="30" r="1" /></g>
    <g transform="translate(196 55) rotate(-20)" stroke="#c6e2ef" strokeWidth="2" fill="none"><path d="M18 18 45 3l14 14-27 15z" fill="#d9edf6" fillOpacity=".75" /><path d="m45 3 5-9 14 14-5 9M32 32l-9 17 12-4 8-11M18 18 3 2l-8 12 14 15M10 23l-19-2M53 12l21-3M33 31l2 18" /><path d="m-16-3 12-7 12 12-12 7zM59 30l13-7 12 12-13 7z" fill="#80aabe" fillOpacity=".48" /></g>
  </svg>;
}

function ActivityFeed({ transactions }) {
  return <section className="dashboard-panel dashboard-activity"><div className="dashboard-section-heading"><div><h2>Recent Activity</h2><p>Latest inventory movements and approvals</p></div><Link to="/reports/items-issued">View reports <ArrowRight size={14} /></Link></div>
    {transactions.length ? <div className="activity-list">{transactions.slice(0, 6).map((entry) => { const Icon = entry.eventType === 'receipt' ? ReceiptText : entry.eventType === 'purchase-order' ? ShoppingCart : entry.eventType === 'item-request' ? ClipboardCheck : Activity; const statusClass = String(entry.status).toLowerCase().replaceAll(' ', '-'); return <article className="activity-row" key={entry.id}><span className={`activity-icon activity-icon--${statusClass}`}><Icon size={16} /></span><div className="activity-row__copy"><strong>{entry.title}</strong><span>{entry.reference ? `${entry.reference} · ` : ''}{entry.description}</span><small>{[entry.section, entry.system].filter(Boolean).join(' / ') || 'Operations'}</small></div><div className="activity-row__meta"><span className={`status-pill status-pill--${statusClass}`}>{entry.status}</span><time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time></div></article>; })}</div> : <EmptyState title="No recent activity" message="Receipts, issues and stock approvals will appear here when recorded." />}
  </section>;
}

function NotificationFeed({ entries, error }) {
  return <section className="dashboard-panel dashboard-notifications"><div className="dashboard-section-heading"><div><h2>Notifications</h2><p>Assigned actions and current alerts</p></div><Link to="/notifications">View all <ArrowRight size={14} /></Link></div>
    {error ? <p className="dashboard-inline-error" role="status">{error}</p> : entries.length ? <div className="dashboard-notification-list">{entries.slice(0, 4).map((entry) => <Link className={`dashboard-notification${entry.readAt ? '' : ' is-unread'}`} to={entry.link} key={entry._id}><span className={`dashboard-notification__icon${entry.type === 'workflow' ? ' is-action' : ''}`}>{entry.type === 'workflow' ? <ClipboardCheck size={16} /> : <PackageOpen size={16} />}</span><span className="dashboard-notification__copy"><strong>{entry.title}</strong><small>{entry.message}</small><time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time></span></Link>)}</div> : <EmptyState title="No active notifications" message="New assigned actions and inventory alerts will appear here." />}
  </section>;
}

export default function Home() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState('');
  const [notificationError, setNotificationError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      dashboardService.getSummary(),
      dashboardService.getInventoryDistribution(),
      dashboardService.getRecentTransactions(),
      notificationService.list().catch((requestError) => {
        if (active) setNotificationError(requestError.response?.data?.message || 'Notifications could not be loaded.');
        return [];
      }),
    ]).then(([summary, distribution, transactions, notificationEntries]) => {
      if (active) { setData({ summary, systems: distribution.entries || [], systemDetails: distribution.systems || [], transactions }); setNotifications(notificationEntries); }
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Dashboard data could not be loaded.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <Loading label="Loading dashboard…" />;
  if (error) return <div className="page-stack"><ErrorState message={error} onRetry={() => window.location.reload()} /></div>;
  const { summary, systems, transactions } = data;
  const shortcuts = QUICK_ACCESS.filter((item) => (
    item.roles ? item.roles.includes(user?.role) : user?.permissions?.includes(item.permission)
  ));

  return <div className="dashboard-page">
    <PageHeader title="Dashboard" eyebrow="DSCMS · MISSION INVENTORY" description="A clear view of inventory readiness and operational activity." breadcrumbs={[{ label: 'Dashboard' }]} />
    <section className="welcome-banner"><div className="welcome-banner__copy"><span className="welcome-kicker">SATISH DHAWAN SPACE CENTRE · SHAR</span><h1>Welcome to DSCMS</h1><p>Efficient Management. Mission Ready.</p><span className="welcome-banner__note">Inventory, procurement and issue workflows in one mission-ready workspace.</span></div><SpaceIllustration /></section>

    <section className="stats-grid dashboard-kpis" aria-label="Inventory summary">
      <Link className="stat-link" to="/inventory"><StatCard tone="blue" label="Total Inventory Items" value={formatNumber(summary.totalInventoryItems)} note="Across all Systems" icon={Boxes} /></Link>
      <Link className="stat-link" to="/inventory"><StatCard tone="green" label="Available Stock" value={formatNumber(summary.availableStock)} note="Spare & Consumables" icon={CircleCheckBig} /></Link>
      <Link className="stat-link" to="/notifications"><StatCard tone="orange" label="Pending Approvals" value={formatNumber(summary.pendingApprovals)} note="Requires Action" icon={ClipboardCheck} /></Link>
      <Link className="stat-link" to="/notifications?filter=stock"><StatCard tone="purple" label="Reorder Alerts" value={formatNumber(summary.reorderAlerts)} note="At or below minimum level" icon={AlertTriangle} /></Link>
    </section>

    <section className="dashboard-main-grid">
      <InventoryPieChart title="Inventory by System" hint="Share of recorded inventory items" entries={systems} centerValue={summary.totalInventoryItems} />
      <ActivityFeed transactions={transactions} />
      <NotificationFeed entries={notifications} error={notificationError} />
    </section>

    <section className="dashboard-lower-grid"><section className="quick-access-panel"><div className="dashboard-section-heading"><div><h2>Quick Access</h2><p>Go directly to common workspaces</p></div></div><div className="dashboard-shortcuts">{shortcuts.map(({ title, description, to, icon: Icon }) => <Link className="dashboard-shortcut" key={title} to={to}><span className="dashboard-shortcut__icon"><Icon size={18} /></span><span><strong>{title}</strong><small>{description}</small></span><ArrowRight size={15} /></Link>)}</div></section></section>
  </div>;
}
