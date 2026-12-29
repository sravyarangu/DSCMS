import { Router } from 'express';
import { getById, help } from '../controllers/itemController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../validators/authValidator.js';
import { validateItemHelpQuery, validateItemId } from '../validators/itemValidator.js';

const router = Router();
const canView = authorizePermission('item', 'view');

router.use(authenticate, auditRequest('item'), canView);
router.get('/help', validateItemHelpQuery, validateRequest, asyncHandler(help));
router.get('/:id', validateItemId, validateRequest, asyncHandler(getById));

export default router;
