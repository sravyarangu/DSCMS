import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import {
  confirmImport,
  downloadTemplate,
  getReferenceOptions,
  listImportHistory,
  listImportedInventory,
  previewImport,
  updateImportedInventoryHealthCondition,
} from '../controllers/controlSystemInventoryController.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizePermission, authorizeRoles } from '../middleware/roleMiddleware.js';
import { ROLES, ROLE_LIST } from '../config/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRequest } from '../validators/authValidator.js';
import { validateImportedInventoryHealthCondition } from '../validators/controlSystemInventoryValidator.js';

const router = Router();
const canView = authorizeRoles(...ROLE_LIST);
const canImport = authorizeRoles(ROLES.ADMINISTRATIVE, ROLES.SUPERVISOR);
const canViewHistory = authorizeRoles(ROLES.ADMINISTRATIVE, ROLES.SUPERVISOR);
const canUpdateCondition = authorizePermission('inventory', 'condition.update');
const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });
const allowedMimeTypes = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
  'application/zip',
]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2, parts: 3 },
  fileFilter(request, file, callback) {
    if (path.extname(file.originalname).toLowerCase() !== '.xlsx' || !allowedMimeTypes.has(file.mimetype)) {
      return callback(Object.assign(new Error('Only .xlsx Excel workbooks are accepted.'), { status: 400 }));
    }
    return callback(null, true);
  },
});

function uploadWorkbook(request, response, next) {
  upload.single('file')(request, response, (error) => {
    if (error) {
      if (error instanceof multer.MulterError) error.status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return next(error);
    }
    return next();
  });
}

router.use(authenticate);
router.get('/template', canImport, asyncHandler(downloadTemplate));
router.get('/options', canView, asyncHandler(getReferenceOptions));
router.get('/records', canView, asyncHandler(listImportedInventory));
router.patch('/records/:id/health-condition', auditRequest('inventory'), canUpdateCondition, validateImportedInventoryHealthCondition, validateRequest, asyncHandler(updateImportedInventoryHealthCondition));
router.get('/history', canViewHistory, asyncHandler(listImportHistory));
router.post('/preview', uploadLimiter, canImport, uploadWorkbook, asyncHandler(previewImport));
router.post('/import', uploadLimiter, auditRequest('controlSystemInventory'), canImport, uploadWorkbook, asyncHandler(confirmImport));

export default router;
