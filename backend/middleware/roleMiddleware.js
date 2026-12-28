export function authorizeRoles(...allowedRoles) {
  return function roleGuard(request, response, next) {
    if (!request.user || !allowedRoles.includes(request.user.role)) {
      return response.status(403).json({ success: false, message: 'You do not have permission to access this resource.' });
    }
    next();
  };
}
