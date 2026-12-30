import { Router } from 'express';
import multer from 'multer';
import {
  approveCurrency,
  approveHealthCondition,
  approveSubsystem,
  approveSystem,
  createCurrency,
  createHealthCondition,
  createSubsystem,
  createSystem,
  deleteCurrency,
  downloadCurrencyImportTemplate,
  importCurrencies,
  listCurrencies,
  listHealthConditions,
  listSubsystems,
  listSystems,
  updateCurrency,
  updateHealthCondition,
  updateSubsystem,
  updateSystem,
  previewCurrencyImport,
} from '../controllers/masterDataController.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { ROLES } from '../config/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const currencyCsvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
  fileFilter(request, file, callback) {
    if (!/\.csv$/i.test(file.originalname)
      || !['text/csv', 'text/plain', 'application/vnd.ms-excel', 'application/octet-stream'].includes(file.mimetype)) {
      return callback(Object.assign(new Error('Only .csv Currency master files are accepted.'), { status: 400 }));
    }
    return callback(null, true);
  },
});

function uploadCurrencyCsv(request, response, next) {
  currencyCsvUpload.single('file')(request, response, (error) => {
    if (error) {
      if (error instanceof multer.MulterError) error.status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return next(error);
    }
    return next();
  });
}

router.use(authenticate, authorizeRoles(ROLES.ADMINISTRATIVE));

router.get('/currencies/import-template', asyncHandler(downloadCurrencyImportTemplate));
router.post('/currencies/import/preview', uploadCurrencyCsv, asyncHandler(previewCurrencyImport));
router.get('/currencies', asyncHandler(listCurrencies));
router.post('/currencies', auditRequest('currency-master'), asyncHandler(createCurrency));
router.post('/currencies/import', auditRequest('currency-master'), uploadCurrencyCsv, asyncHandler(importCurrencies));
router.patch('/currencies/:id', auditRequest('currency-master'), asyncHandler(updateCurrency));
router.post('/currencies/:id/approve', auditRequest('currency-master'), asyncHandler(approveCurrency));
router.delete('/currencies/:id', auditRequest('currency-master'), asyncHandler(deleteCurrency));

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
