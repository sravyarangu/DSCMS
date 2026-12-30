import { Router } from 'express';
import { download } from '../controllers/reportController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate, authorizePermission('reports', 'view'));
router.get('/:reportId', asyncHandler(download));

export default router;
