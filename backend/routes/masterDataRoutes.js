import { Router } from 'express';
import {
  approveHealthCondition,
  approveSubsystem,
  approveSystem,
  createHealthCondition,
  createSubsystem,
  createSystem,
  listHealthConditions,
  listSubsystems,
  listSystems,
  updateHealthCondition,
  updateSubsystem,
  updateSystem,
} from '../controllers/masterDataController.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { ROLES } from '../config/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(authenticate, authorizeRoles(ROLES.ADMINISTRATIVE));

router.get('/systems', asyncHandler(listSystems));
router.post('/systems', auditRequest('system-master'), asyncHandler(createSystem));
router.patch('/systems/:id', auditRequest('system-master'), asyncHandler(updateSystem));
router.post('/systems/:id/approve', auditRequest('system-master'), asyncHandler(approveSystem));

router.get('/subsystems', asyncHandler(listSubsystems));
router.post('/subsystems', auditRequest('subsystem-master'), asyncHandler(createSubsystem));
router.patch('/subsystems/:id', auditRequest('subsystem-master'), asyncHandler(updateSubsystem));
router.post('/subsystems/:id/approve', auditRequest('subsystem-master'), asyncHandler(approveSubsystem));

router.get('/health-conditions', asyncHandler(listHealthConditions));
router.post('/health-conditions', auditRequest('health-condition-master'), asyncHandler(createHealthCondition));
router.patch('/health-conditions/:id', auditRequest('health-condition-master'), asyncHandler(updateHealthCondition));
router.post('/health-conditions/:id/approve', auditRequest('health-condition-master'), asyncHandler(approveHealthCondition));

export default router;
