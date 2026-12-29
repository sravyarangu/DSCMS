import { usePermission } from '../../hooks/usePermission.js';

export default function PermissionGuard({ permission, children }) {
  const allowed = usePermission(permission);
  if (!allowed) {
    return (
      <section className="panel" role="alert">
        <h1>Access denied</h1>
        <p>You do not have permission to view this page.</p>
      </section>
    );
  }
  return children;
}
