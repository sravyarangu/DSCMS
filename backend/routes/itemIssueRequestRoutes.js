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
} from '../controllers/itemIssueRequestController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../validators/authValidator.js';
import { validateItemIssueComments, validateItemIssueRequest, validateItemIssueRequestId } from '../validators/itemIssueRequestValidator.js';

const router = Router();
const canView = authorizePermission('itemRequest', 'view');
const canCreate = authorizePermission('itemRequest', 'create');
const canEdit = authorizePermission('itemRequest', 'edit');
const canSubmit = authorizePermission('itemRequest', 'submit');
const canApprove = authorizePermission('itemRequest', 'approve');
const canReject = authorizePermission('itemRequest', 'reject');
const canReturn = authorizePermission('itemRequest', 'return');
const canPost = authorizePermission('itemRequest', 'post');

router.use(authenticate, auditRequest('itemRequest'));
router.get('/options', canView, asyncHandler(options));
router.get('/', canView, asyncHandler(list));
router.get('/:id', canView, validateItemIssueRequestId, validateRequest, asyncHandler(getById));
router.post('/', canCreate, validateItemIssueRequest, validateRequest, asyncHandler(create));
router.put('/:id', canEdit, validateItemIssueRequestId, validateItemIssueRequest, validateRequest, asyncHandler(update));
router.post('/:id/submit', canSubmit, validateItemIssueRequestId, validateRequest, asyncHandler(submit));
router.post('/:id/approve', canApprove, validateItemIssueRequestId, validateItemIssueComments, validateRequest, asyncHandler(approve));
router.post('/:id/reject', canReject, validateItemIssueRequestId, validateItemIssueComments, validateRequest, asyncHandler(reject));
router.post('/:id/return', canReturn, validateItemIssueRequestId, validateItemIssueComments, validateRequest, asyncHandler(returnForCorrection));
router.post('/:id/post', canPost, validateItemIssueRequestId, validateRequest, asyncHandler(post));

export default router;
