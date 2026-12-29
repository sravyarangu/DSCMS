import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { usePermission } from '../../hooks/usePermission.js';
import Loading from './Loading.jsx';

export default function ProtectedRoute({ permission, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const hasPermission = usePermission(permission);

  if (loading) return <Loading fullPage label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (permission && !hasPermission) {
    return <section className="panel" role="alert"><h1>Access denied</h1><p>You do not have permission to view this page.</p></section>;
  }
  return children || <Outlet />;
}
