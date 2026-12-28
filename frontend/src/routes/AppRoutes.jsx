import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from '../components/common/ProtectedRoute.jsx';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import ForgotPassword from '../pages/ForgotPassword.jsx';
import Home from '../pages/Home.jsx';
import InventoryDashboard from '../pages/InventoryDashboard.jsx';
import Login from '../pages/Login.jsx';
import ModulePlaceholder from '../pages/ModulePlaceholder.jsx';
import NotFound from '../pages/NotFound.jsx';
import ResetPassword from '../pages/ResetPassword.jsx';

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route index element={<Home />} />
          <Route path="inventory" element={<InventoryDashboard />} />
          <Route path="inventory-master" element={<ModulePlaceholder />} />
          <Route path="receipts" element={<ModulePlaceholder />} />
          <Route path="issues" element={<ModulePlaceholder />} />
          <Route path="stock-transfers" element={<ModulePlaceholder />} />
        </Route>
      </Route>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
