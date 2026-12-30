import { Router } from 'express';
import { getAccessConfiguration, createUser, getUserOptions, listUsers, updateRolePermissions, updateUser } from '../controllers/accessController.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate, auditRequest('access-control'));
router.get('/users/options', authorizePermission('users', 'manage'), asyncHandler(getUserOptions));
router.get('/users', authorizePermission('users', 'manage'), asyncHandler(listUsers));
router.post('/users', authorizePermission('users', 'manage'), asyncHandler(createUser));
router.patch('/users/:id', authorizePermission('users', 'manage'), asyncHandler(updateUser));
router.get('/roles', authorizePermission('permissions', 'manage'), asyncHandler(getAccessConfiguration));
router.put('/roles/:role', authorizePermission('permissions', 'manage'), asyncHandler(updateRolePermissions));

export default router;
