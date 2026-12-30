import { Bell, LogOut } from 'lucide-react';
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

export default function ApplicationHeader({ variant = 'app' }) {
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const unreadCount = notifications.filter(({ readAt }) => !readAt).length;

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    async function loadNotifications() {
      try {
        const entries = await notificationService.list();
        if (active) {
          setNotifications(entries);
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
  }, [user?.id]);

  async function openNotification(notification) {
    if (!notification.readAt) {
      try {
        const updated = await notificationService.markRead(notification._id);
        setNotifications((current) => current.map((entry) => entry._id === updated._id ? updated : entry));
      } catch (error) {
        setNotificationError(error.response?.data?.message || 'Notification could not be marked as read.');
        return;
      }
    }
    setNotificationsOpen(false);
  }

  return (
    <header className={`app-header ${variant === 'login' ? 'login-header' : ''}`}>
      <BrandLogo />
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
            <span className="account-name">{user.name}<small>{user.role}</small></span>
            <div className="notification-center">
              <button className="button button--quiet notification-toggle" type="button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen((open) => !open)}>
                <Bell size={17} />{unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
              </button>
              {notificationsOpen && (
                <section className="notification-panel" aria-label="Notifications">
                  <div className="notification-panel__heading"><strong>Notifications</strong><span>{unreadCount} unread</span></div>
                  {notificationError && <p className="notification-error" role="alert">{notificationError}</p>}
                  {!notifications.length && !notificationError && <p className="notification-empty">No notifications.</p>}
                  {notifications.map((notification) => (
                    <Link
                      className={`notification-entry${notification.readAt ? '' : ' notification-entry--unread'}`}
                      key={notification._id}
                      to={notification.link}
                      onClick={() => openNotification(notification)}
                    >
                      <strong>{notification.title}</strong>
                      <span>{notification.message}</span>
                      {notification.emailStatus !== 'sent' && <small>{notification.emailStatus === 'not_configured' ? 'Email is not configured.' : 'Email delivery failed.'}</small>}
                    </Link>
                  ))}
                </section>
              )}
            </div>
            <button className="button button--quiet" type="button" onClick={logout} aria-label="Log out">
              <LogOut size={16} /> <span>Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
