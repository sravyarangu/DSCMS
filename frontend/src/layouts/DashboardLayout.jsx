import { Outlet } from 'react-router-dom';
import AppHeader from '../components/common/AppHeader.jsx';
import Sidebar from '../components/common/Sidebar.jsx';

export default function DashboardLayout() {
  return (
    <div className="app-shell">
      <AppHeader />
      <div className="app-body">
        <Sidebar />
        <main className="main-content"><Outlet /></main>
      </div>
      <footer className="app-footer">DSCMS · Internal inventory management</footer>
    </div>
  );
}
