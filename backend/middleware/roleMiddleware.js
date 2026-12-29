import { getPermissionsForRole } from '../config/permissions.js';
import Role from '../models/Role.js';

export function authorizeRoles(...allowedRoles) {
  return function roleGuard(request, response, next) {
    if (!request.user || !allowedRoles.includes(request.user.role)) {
      return response.status(403).json({ success: false, message: 'You do not have permission to access this resource.' });
    }
    next();
  };
}

export function authorizePermission(module, action) {
  const permission = `${module}.${action}`;
  return async function permissionGuard(request, response, next) {
    try {
      if (!request.user) {
        return response.status(403).json({
          success: false,
          message: 'You do not have permission to perform this action.',
          code: 'PERMISSION_DENIED',
        });
      }
      const role = await Role.findOne({ name: request.user.role }).select('permissions').lean();
      const permissions = role ? role.permissions : getPermissionsForRole(request.user.role);
      if (!permissions.includes(permission)) {
        return response.status(403).json({
          success: false,
          message: 'You do not have permission to perform this action.',
          code: 'PERMISSION_DENIED',
        });
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
