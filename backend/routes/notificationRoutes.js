import { Router } from 'express';
import { param } from 'express-validator';
import { list, markAllRead, markRead } from '../controllers/notificationController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../validators/authValidator.js';

const router = Router();
router.use(authenticate);
router.get('/', asyncHandler(list));
router.post('/read-all', asyncHandler(markAllRead));
router.post('/:id/read', param('id').isMongoId().withMessage('Notification ID is invalid.'), validateRequest, asyncHandler(markRead));

export default router;
