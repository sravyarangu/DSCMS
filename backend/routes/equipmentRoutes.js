import { Router } from 'express';
import {
  create,
  getById,
  list,
  options,
  update,
} from '../controllers/equipmentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../validators/authValidator.js';
import { validateCreateEquipment, validateEquipmentId, validateUpdateEquipment } from '../validators/equipmentValidator.js';

const router = Router();
const canView = authorizePermission('equipment', 'view');
const canCreate = authorizePermission('equipment', 'create');
const canEdit = authorizePermission('equipment', 'edit');

router.use(authenticate, auditRequest('equipment'));
router.get('/options', canView, asyncHandler(options));
router.get('/', canView, asyncHandler(list));
router.get('/:id', canView, validateEquipmentId, validateRequest, asyncHandler(getById));
router.post('/', canCreate, validateCreateEquipment, validateRequest, asyncHandler(create));
router.put('/:id', canEdit, validateEquipmentId, validateUpdateEquipment, validateRequest, asyncHandler(update));

export default router;
