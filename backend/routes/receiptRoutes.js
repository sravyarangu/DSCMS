import { Router } from 'express';
import {
  approve,
  create,
  getById,
  list,
  options,
  post,
  reject,
  returnForCorrection,
  submit,
  update,
} from '../controllers/receiptController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../validators/authValidator.js';
import { validateApprovalComments, validateReceipt, validateReceiptId } from '../validators/receiptValidator.js';

const router = Router();
const canView = authorizePermission('receipt', 'view');
const canCreate = authorizePermission('receipt', 'create');
const canEdit = authorizePermission('receipt', 'edit');
const canSubmit = authorizePermission('receipt', 'submit');
const canApprove = authorizePermission('receipt', 'approve');
const canReject = authorizePermission('receipt', 'reject');
const canReturn = authorizePermission('receipt', 'return');
const canPost = authorizePermission('receipt', 'post');

router.use(authenticate, auditRequest('receipt'));
router.get('/options', canView, asyncHandler(options));
router.get('/', canView, asyncHandler(list));
router.get('/:id', canView, validateReceiptId, validateRequest, asyncHandler(getById));
router.post('/', canCreate, validateReceipt, validateRequest, asyncHandler(create));
router.put('/:id', canEdit, validateReceiptId, validateReceipt, validateRequest, asyncHandler(update));
router.post('/:id/submit', canSubmit, validateReceiptId, validateRequest, asyncHandler(submit));
router.post('/:id/approve', canApprove, validateReceiptId, validateApprovalComments, validateRequest, asyncHandler(approve));
router.post('/:id/reject', canReject, validateReceiptId, validateApprovalComments, validateRequest, asyncHandler(reject));
router.post('/:id/return', canReturn, validateReceiptId, validateApprovalComments, validateRequest, asyncHandler(returnForCorrection));
router.post('/:id/post', canPost, validateReceiptId, validateRequest, asyncHandler(post));

export default router;
