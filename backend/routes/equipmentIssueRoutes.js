import { Router } from 'express';
import {
  approve,
  create,
  getById,
  list,
  options,
  post,
  returnForCorrection,
  reject,
  submit,
  update,
} from '../controllers/equipmentIssueController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../validators/authValidator.js';
import { validateEquipmentIssue, validateEquipmentIssueComments, validateEquipmentIssueId } from '../validators/equipmentIssueValidator.js';

const router = Router();
const canView = authorizePermission('equipmentIssue', 'view');
const canCreate = authorizePermission('equipmentIssue', 'create');
const canEdit = authorizePermission('equipmentIssue', 'edit');
const canSubmit = authorizePermission('equipmentIssue', 'submit');
const canApprove = authorizePermission('equipmentIssue', 'approve');
const canReject = authorizePermission('equipmentIssue', 'reject');
const canReturn = authorizePermission('equipmentIssue', 'return');
const canPost = authorizePermission('equipmentIssue', 'post');

router.use(authenticate, auditRequest('equipmentIssue'));
router.get('/options', canView, asyncHandler(options));
router.get('/', canView, asyncHandler(list));
router.get('/:id', canView, validateEquipmentIssueId, validateRequest, asyncHandler(getById));
router.post('/', canCreate, validateEquipmentIssue, validateRequest, asyncHandler(create));
router.put('/:id', canEdit, validateEquipmentIssueId, validateEquipmentIssue, validateRequest, asyncHandler(update));
router.post('/:id/submit', canSubmit, validateEquipmentIssueId, validateRequest, asyncHandler(submit));
router.post('/:id/approve', canApprove, validateEquipmentIssueId, validateEquipmentIssueComments, validateRequest, asyncHandler(approve));
router.post('/:id/reject', canReject, validateEquipmentIssueId, validateEquipmentIssueComments, validateRequest, asyncHandler(reject));
router.post('/:id/return', canReturn, validateEquipmentIssueId, validateEquipmentIssueComments, validateRequest, asyncHandler(returnForCorrection));
router.post('/:id/post', canPost, validateEquipmentIssueId, validateRequest, asyncHandler(post));

export default router;
