import { Bell, ChevronDown, LogOut, Menu, PanelLeftClose, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { notificationService } from '../../services/notificationService.js';
import BrandLogo from './BrandLogo.jsx';

export function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const formatted = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  return <time dateTime={now.toISOString()}>{formatted}</time>;
}

export default function ApplicationHeader({ variant = 'app', onToggleSidebar, sidebarCollapsed = false, onUnreadCountChange }) {
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationFilter, setNotificationFilter] = useState('all');
  const [notificationError, setNotificationError] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const unreadCount = notifications.filter(({ readAt }) => !readAt).length;
  const visibleNotifications = notifications.filter((notification) => (
    notificationFilter === 'all'
    || (notificationFilter === 'unread' && !notification.readAt)
    || (notificationFilter === 'actions' && notification.type === 'workflow')
    || (notificationFilter === 'stock' && notification.type === 'inventory-alert')
  ));

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    async function loadNotifications() {
      try {
        const entries = await notificationService.list();
        if (active) {
          setNotifications(entries);
          onUnreadCountChange?.(entries.filter(({ readAt }) => !readAt).length);
          setNotificationError('');
        }
      } catch (error) {
        if (active) setNotificationError(error.response?.data?.message || 'Notifications could not be loaded.');
      }
    }
    loadNotifications();
    const timer = window.setInterval(loadNotifications, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user?.id, onUnreadCountChange]);

  async function openNotification(notification) {
    if (!notification.readAt) {
      try {
        const updated = await notificationService.markRead(notification._id);
        setNotifications((current) => {
          const next = current.map((entry) => entry._id === updated._id ? updated : entry);
          onUnreadCountChange?.(next.filter(({ readAt }) => !readAt).length);
          return next;
        });
      } catch (error) {
        setNotificationError(error.response?.data?.message || 'Notification could not be marked as read.');
        return;
      }
    }
    setNotificationsOpen(false);
  }

  return (
    <header className={`app-header ${variant === 'login' ? 'login-header' : ''}`}>
      {variant === 'login' && <BrandLogo />}
      {variant === 'app' && <button className="shell-toggle" type="button" onClick={onToggleSidebar} aria-label={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}><span className="shell-toggle__wide"><PanelLeftClose size={18} /></span><span className="shell-toggle__compact"><Menu size={18} /></span></button>}
      <div className={variant === 'login' ? 'login-header__title' : 'brand-title'}>
        <strong>Digital Spare and Consumables Management System</strong>
        <span>DSCMS</span>
      </div>
      <div className="header-account">
        <div className="institution">
          <strong>LSSF-SHAR</strong>
          <span>SDSC SHAR</span>
          <Clock />
        </div>
        {user && (
          <div className="account-controls">
            <div className="notification-center">
              <button className="button button--quiet notification-toggle" type="button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen((open) => !open)}>
                <Bell size={17} />{unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
              </button>
              {notificationsOpen && (
                <section className="notification-panel" aria-label="Notifications">
                  <div className="notification-panel__heading"><strong>Notifications</strong><span>{unreadCount} unread</span></div>
                  <div className="notification-filters" role="group" aria-label="Filter notifications">
                    {[['all', 'All'], ['unread', 'Unread'], ['actions', 'Actions'], ['stock', 'Stock']].map(([value, label]) => <button key={value} type="button" className={notificationFilter === value ? 'is-selected' : ''} aria-pressed={notificationFilter === value} onClick={() => setNotificationFilter(value)}>{label}</button>)}
                  </div>
                  {notificationError && <p className="notification-error" role="alert">{notificationError}</p>}
                  {!visibleNotifications.length && !notificationError && <p className="notification-empty">No notifications in this view.</p>}
                  {visibleNotifications.map((notification) => (
                    <Link
                      className={`notification-entry${notification.readAt ? '' : ' notification-entry--unread'}${notification.type === 'workflow' ? ' notification-entry--action' : ' notification-entry--stock'}`}
                      key={notification._id}
                      to={notification.link}
                      onClick={() => openNotification(notification)}
                    >
                      <strong>{notification.title}</strong>
                      <small>{notification.type === 'workflow' ? 'Action required' : 'Inventory alert'}</small>
                      <span>{notification.message}</span>
                      {notification.emailStatus !== 'sent' && <small>{notification.emailStatus === 'not_configured' ? 'Email is not configured.' : 'Email delivery failed.'}</small>}
                    </Link>
                  ))}
                </section>
              )}
            </div>
            <div className="profile-menu">
              <button className="profile-trigger" type="button" aria-expanded={profileOpen} onClick={() => setProfileOpen((open) => !open)}>
                <span className="profile-avatar" aria-hidden="true">{String(user.name || 'U').trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}</span>
                <span className="profile-trigger__copy"><strong>{user.name}</strong><small>{user.designation || user.role}</small></span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              {profileOpen && <div className="profile-dropdown" role="menu">
                <Link role="menuitem" to="/profile" onClick={() => setProfileOpen(false)}><UserRound size={15} /> Profile</Link>
                <Link role="menuitem" to="/change-password" onClick={() => setProfileOpen(false)}>Change Password</Link>
                <button role="menuitem" type="button" onClick={logout}><LogOut size={15} /> Logout</button>
              </div>}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
