import { Router } from 'express';
import multer from 'multer';
import { ROLES } from '../config/roles.js';
import { deleteGenericMaster, createGenericMaster, genericDatabaseInfo, genericLocationFile, listGenericMaster, updateGenericMaster } from '../controllers/genericMasterController.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizePermission, authorizeRoles } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const canManage = authorizeRoles(ROLES.ADMINISTRATIVE, ROLES.SUPERVISOR, ROLES.ENGINEER, ROLES.APPROVER);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 2, fields: 20, parts: 24 }, fileFilter(request, file, callback) {
  const image = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
  const document = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.mimetype);
  const allowed = file.fieldname === 'itemImage' ? image : file.fieldname === 'attachment' ? (document || image) : false;
  if (!allowed) return callback(Object.assign(new Error('Item images must be JPEG, PNG, or WebP. Attachments must be PDF, DOCX, or an image.'), { status: 400 }));
  return callback(null, true);
} });

router.use(authenticate, authorizePermission('generics', 'view'));
router.get('/dba', asyncHandler(genericDatabaseInfo));
router.get('/locations/:id/files/:kind', asyncHandler(genericLocationFile));
router.get('/:type', asyncHandler(listGenericMaster));
router.post('/:type', canManage, upload.fields([{ name: 'attachment', maxCount: 1 }, { name: 'itemImage', maxCount: 1 }]), auditRequest('generic-master'), asyncHandler(createGenericMaster));
router.patch('/:type/:id', canManage, upload.fields([{ name: 'attachment', maxCount: 1 }, { name: 'itemImage', maxCount: 1 }]), auditRequest('generic-master'), asyncHandler(updateGenericMaster));
router.delete('/:type/:id', canManage, auditRequest('generic-master'), asyncHandler(deleteGenericMaster));

export default router;
