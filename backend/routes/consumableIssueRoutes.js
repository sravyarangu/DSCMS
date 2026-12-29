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
} from '../controllers/consumableIssueController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../validators/authValidator.js';
import { validateConsumableIssue, validateConsumableIssueComments, validateConsumableIssueId } from '../validators/consumableIssueValidator.js';

const router = Router();
const canView = authorizePermission('consumableIssue', 'view');
const canCreate = authorizePermission('consumableIssue', 'create');
const canEdit = authorizePermission('consumableIssue', 'edit');
const canSubmit = authorizePermission('consumableIssue', 'submit');
const canApprove = authorizePermission('consumableIssue', 'approve');
const canReject = authorizePermission('consumableIssue', 'reject');
const canReturn = authorizePermission('consumableIssue', 'return');
const canPost = authorizePermission('consumableIssue', 'post');

router.use(authenticate, auditRequest('consumableIssue'));
router.get('/options', canView, asyncHandler(options));
router.get('/', canView, asyncHandler(list));
router.get('/:id', canView, validateConsumableIssueId, validateRequest, asyncHandler(getById));
router.post('/', canCreate, validateConsumableIssue, validateRequest, asyncHandler(create));
router.put('/:id', canEdit, validateConsumableIssueId, validateConsumableIssue, validateRequest, asyncHandler(update));
router.post('/:id/submit', canSubmit, validateConsumableIssueId, validateRequest, asyncHandler(submit));
router.post('/:id/approve', canApprove, validateConsumableIssueId, validateConsumableIssueComments, validateRequest, asyncHandler(approve));
router.post('/:id/reject', canReject, validateConsumableIssueId, validateConsumableIssueComments, validateRequest, asyncHandler(reject));
router.post('/:id/return', canReturn, validateConsumableIssueId, validateConsumableIssueComments, validateRequest, asyncHandler(returnForCorrection));
router.post('/:id/post', canPost, validateConsumableIssueId, validateRequest, asyncHandler(post));

export default router;
