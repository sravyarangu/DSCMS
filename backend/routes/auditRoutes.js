import { Router } from 'express';
import { exportAuditLogs, listAuditLogs } from '../controllers/auditController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.get('/export', authenticate, authorizePermission('audit', 'view'), asyncHandler(exportAuditLogs));
router.get('/', authenticate, authorizePermission('audit', 'view'), asyncHandler(listAuditLogs));

export default router;
