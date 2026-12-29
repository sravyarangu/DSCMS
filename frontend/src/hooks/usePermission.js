import { useAuth } from './useAuth.js';

export function usePermission(permission) {
  const { user } = useAuth();
  return Boolean(user?.permissions?.includes(permission));
}
