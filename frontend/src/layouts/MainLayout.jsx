import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import ApplicationHeader from '../components/common/ApplicationHeader.jsx';
import Sidebar from '../components/common/Sidebar.jsx';

export default function MainLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  return (
    <div className={`app-shell${sidebarCollapsed ? ' app-shell--nav-collapsed' : ''}`}>
      <ApplicationHeader onToggleSidebar={() => setSidebarCollapsed((collapsed) => !collapsed)} sidebarCollapsed={sidebarCollapsed} onUnreadCountChange={setUnreadNotificationCount} />
      <div className="app-body">
        <Sidebar collapsed={sidebarCollapsed} notificationCount={unreadNotificationCount} />
        <main className="main-content"><Outlet /></main>
      </div>
      <footer className="app-footer">Digital Spare and Consumables Management System · SDSC SHAR</footer>
    </div>
  );
}
