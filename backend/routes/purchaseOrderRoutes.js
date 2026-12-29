import { Router } from 'express';
import multer from 'multer';
import {
  attachment,
  create,
  getById,
  list,
  options,
  remove,
  update,
} from '../controllers/purchaseOrderController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../validators/authValidator.js';
import { validatePurchaseOrder, validatePurchaseOrderId } from '../validators/purchaseOrderValidator.js';

const router = Router();
const viewOrders = authorizePermission('purchaseOrder', 'view');
const createOrders = authorizePermission('purchaseOrder', 'create');
const editOrders = authorizePermission('purchaseOrder', 'edit');
const deleteOrders = authorizePermission('purchaseOrder', 'delete');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(request, file, callback) {
    const extension = file.originalname.toLowerCase().split('.').pop();
    const validPdf = extension === 'pdf' && file.mimetype === 'application/pdf';
    const validDocx = extension === 'docx' && file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (!validPdf && !validDocx) {
      return callback(Object.assign(new Error('Only PDF and DOCX attachments are allowed.'), { status: 400 }));
    }
    return callback(null, true);
  },
});

function receiveAttachment(request, response, next) {
  upload.single('attachment')(request, response, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      error.status = 413;
      error.message = 'Attachment must be 10 MB or smaller.';
    } else if (error instanceof multer.MulterError) {
      error.status = 400;
      error.message = 'The attachment could not be accepted.';
    }
    return next(error);
  });
}

function validateFileSignature(request, response, next) {
  if (!request.file) return next();
  const bytes = request.file.buffer;
  const validPdf = request.file.mimetype === 'application/pdf' && bytes.subarray(0, 5).toString('ascii') === '%PDF-';
  const validDocx = request.file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    && bytes.subarray(0, 4).toString('hex') === '504b0304';
  if (!validPdf && !validDocx) {
    return next(Object.assign(new Error('The attachment content does not match a supported PDF or DOCX file.'), { status: 400 }));
  }
  request.validatedAttachment = {
    filename: request.file.originalname,
    mimeType: request.file.mimetype,
    size: request.file.size,
    data: request.file.buffer,
  };
  return next();
}

router.use(authenticate, auditRequest('purchaseOrder'));
router.get('/options', viewOrders, asyncHandler(options));
router.get('/', viewOrders, asyncHandler(list));
router.get('/:id/attachment', viewOrders, validatePurchaseOrderId, asyncHandler(attachment));
router.get('/:id', viewOrders, validatePurchaseOrderId, asyncHandler(getById));
router.post('/', createOrders, receiveAttachment, validateFileSignature, validatePurchaseOrder, validateRequest, asyncHandler((request, response) => {
  request.file = request.validatedAttachment;
  return create(request, response);
}));
router.put('/:id', editOrders, validatePurchaseOrderId, receiveAttachment, validateFileSignature, validatePurchaseOrder, validateRequest, asyncHandler((request, response) => {
  request.file = request.validatedAttachment;
  return update(request, response);
}));
router.delete('/:id', deleteOrders, validatePurchaseOrderId, asyncHandler(remove));

export default router;
