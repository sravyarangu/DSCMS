import { Outlet } from 'react-router-dom';
import ApplicationHeader from '../components/common/ApplicationHeader.jsx';
import Sidebar from '../components/common/Sidebar.jsx';

export default function MainLayout() {
  return (
    <div className="app-shell">
      <ApplicationHeader />
      <div className="app-body">
        <Sidebar />
        <main className="main-content"><Outlet /></main>
      </div>
      <footer className="app-footer">Digital Spare and Consumables Management System · SDSC SHAR</footer>
    </div>
  );
}
