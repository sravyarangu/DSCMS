import { Bell, Check, CircleAlert, ClipboardCheck, PackageOpen, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { notificationService } from '../services/notificationService.js';

function notificationIcon(notification) {
  if (notification.type === 'workflow') return ClipboardCheck;
  if (/stock|spare/i.test(notification.title)) return PackageOpen;
  return CircleAlert;
}

export default function Notifications() {
  const [searchParams] = useSearchParams();
  const [entries, setEntries] = useState([]);
  const [filter, setFilter] = useState(() => searchParams.get('filter') === 'stock' ? 'stock' : 'important');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [workingId, setWorkingId] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  async function load() {
    setLoading(true); setError('');
    try { setEntries(await notificationService.list()); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Notifications could not be loaded.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  async function markRead(entry) {
    setWorkingId(entry._id);
    try { const updated = await notificationService.markRead(entry._id); setEntries((current) => current.map((item) => item._id === updated._id ? updated : item)); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Notification could not be updated.'); }
    finally { setWorkingId(''); }
  }
  async function markAllRead() {
    setMarkingAll(true); setError('');
    try {
      const { readAt } = await notificationService.markAllRead();
      setEntries((current) => current.map((entry) => entry.readAt ? entry : { ...entry, readAt }));
    } catch (requestError) { setError(requestError.response?.data?.message || 'Notifications could not be marked as read.'); }
    finally { setMarkingAll(false); }
  }
  const unread = entries.filter((entry) => !entry.readAt).length;
  const actions = entries.filter((entry) => !entry.readAt && entry.type === 'workflow').length;
  const stockAlerts = entries.filter((entry) => !entry.readAt && entry.type === 'inventory-alert').length;
  const isImportant = (entry) => !entry.readAt && (entry.type === 'workflow' || /low.*stock|bad health|shelf life .*expired|shelf life .*ending soon/i.test(entry.title));
  const visible = entries.filter((entry) => filter === 'all' || (filter === 'important' && isImportant(entry)) || (filter === 'unread' && !entry.readAt) || (filter === 'actions' && entry.type === 'workflow') || (filter === 'stock' && entry.type === 'inventory-alert'));
  return <div className="page-stack">
    <PageHeader title="Notifications" eyebrow="OPERATIONS" description="Review assigned actions and inventory alerts." breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Notifications' }]} actions={<button className="button button--outline" type="button" onClick={load} disabled={loading}><RefreshCw size={15} /> Refresh</button>} />
    {error && <ErrorState message={error} onRetry={load} />}
    <section className="panel notification-page-panel">
      <div className="notification-summary-grid">
        <div><span>Unread</span><strong>{unread}</strong></div>
        <div><span>Actions requiring attention</span><strong>{actions}</strong></div>
        <div><span>Stock alerts</span><strong>{stockAlerts}</strong></div>
      </div>
      <div className="notification-page-toolbar"><div className="notification-page-filters" role="group" aria-label="Filter notifications">{[['important', 'Important'], ['actions', 'Actions'], ['stock', 'Stock alerts'], ['unread', 'Unread'], ['all', 'All']].map(([value, label]) => <button key={value} type="button" className={filter === value ? 'is-selected' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div><button className="button button--outline" type="button" onClick={markAllRead} disabled={markingAll || unread === 0}><Check size={15} />{markingAll ? 'Marking read…' : 'Mark all read'}</button></div>
      {loading ? <Loading label="Loading notifications…" /> : !visible.length ? <EmptyState title="No notifications" message="There are no active notifications in this view." /> : <div className="notification-list">{visible.map((entry) => { const Icon = notificationIcon(entry); return <article className={`notification-card${entry.readAt ? '' : ' notification-card--unread'}`} key={entry._id}>
        <span className={`notification-card__icon${entry.type === 'workflow' ? ' notification-card__icon--action' : ''}`}><Icon size={18} /></span>
        <div className="notification-card__content"><div className="notification-card__meta"><span>{entry.type === 'workflow' ? 'Action required' : 'Inventory alert'}</span><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString('en-IN')}</time></div><h2>{entry.title}</h2><p>{entry.message}</p><Link to={entry.link}>Open related module</Link></div>
        {!entry.readAt && <button className="button button--outline notification-card__read" type="button" onClick={() => markRead(entry)} disabled={workingId === entry._id}><Check size={15} /> Mark read</button>}
      </article>; })}</div>}
    </section>
  </div>;
}
