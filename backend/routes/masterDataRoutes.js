import { Router } from 'express';
import multer from 'multer';
import {
  approveCurrency,
  approveVendor,
  downloadVendorImportTemplate,
  importVendors,
  previewVendorImport,
  approveHealthCondition,
  approveSubsystem,
  approveSystem,
  createCurrency,
  createHealthCondition,
  createSubsystem,
  createSystem,
  deleteCurrency,
  deleteSubsystem,
  downloadCurrencyImportTemplate,
  importCurrencies,
  listCurrencies,
  listVendors,
  listHealthConditions,
  listSubsystems,
  listSystems,
  updateCurrency,
  updateVendor,
  updateHealthCondition,
  updateSubsystem,
  updateSystem,
  previewCurrencyImport,
} from '../controllers/masterDataController.js';
import { auditRequest } from '../middleware/auditMiddleware.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizePermission, authorizeRoles } from '../middleware/roleMiddleware.js';
import { ROLES } from '../config/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const currencyCsvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
  fileFilter(request, file, callback) {
    const csv = /\.csv$/i.test(file.originalname);
    const xlsx = /\.xlsx$/i.test(file.originalname);
    if ((!csv && !xlsx) || (csv && !['text/csv', 'text/plain', 'application/vnd.ms-excel', 'application/octet-stream'].includes(file.mimetype))
      || (xlsx && file.mimetype !== 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' && file.mimetype !== 'application/octet-stream')) {
      return callback(Object.assign(new Error('Upload a .csv or .xlsx Currency master file.'), { status: 400 }));
    }
    return callback(null, true);
  },
});
const vendorWorkbookUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 1 }, fileFilter(request, file, callback) {
  if (!/\.xlsx$/i.test(file.originalname)) return callback(Object.assign(new Error('Only .xlsx Vendor workbooks are accepted.'), { status: 400 }));
  return callback(null, true);
} });
function uploadVendorWorkbook(request, response, next) {
  vendorWorkbookUpload.single('file')(request, response, (error) => {
    if (error) { if (error instanceof multer.MulterError) error.status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400; return next(error); }
    return next();
  });
}

function uploadCurrencyCsv(request, response, next) {
  currencyCsvUpload.single('file')(request, response, (error) => {
    if (error) {
      if (error instanceof multer.MulterError) error.status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return next(error);
    }
    return next();
  });
}

router.use(authenticate);
const adminOnly = authorizeRoles(ROLES.ADMINISTRATIVE);
const genericRead = authorizePermission('generics', 'view');
const genericWrite = authorizeRoles(ROLES.ADMINISTRATIVE, ROLES.SUPERVISOR, ROLES.ENGINEER, ROLES.APPROVER);

router.get('/currencies/import-template', adminOnly, asyncHandler(downloadCurrencyImportTemplate));
router.post('/currencies/import/preview', adminOnly, uploadCurrencyCsv, asyncHandler(previewCurrencyImport));
router.get('/currencies', adminOnly, asyncHandler(listCurrencies));
router.post('/currencies', adminOnly, auditRequest('currency-master'), asyncHandler(createCurrency));
router.post('/currencies/import', adminOnly, auditRequest('currency-master'), uploadCurrencyCsv, asyncHandler(importCurrencies));
router.patch('/currencies/:id', adminOnly, auditRequest('currency-master'), asyncHandler(updateCurrency));
router.post('/currencies/:id/approve', adminOnly, auditRequest('currency-master'), asyncHandler(approveCurrency));
router.delete('/currencies/:id', adminOnly, auditRequest('currency-master'), asyncHandler(deleteCurrency));
router.get('/vendors/import-template', adminOnly, asyncHandler(downloadVendorImportTemplate));
router.get('/vendors', adminOnly, asyncHandler(listVendors));
router.patch('/vendors/:id', adminOnly, auditRequest('vendor-master'), asyncHandler(updateVendor));
router.post('/vendors/:id/approve', adminOnly, auditRequest('vendor-master'), asyncHandler(approveVendor));
router.post('/vendors/import/preview', adminOnly, uploadVendorWorkbook, asyncHandler(previewVendorImport));
router.post('/vendors/import', adminOnly, auditRequest('vendor-master'), uploadVendorWorkbook, asyncHandler(importVendors));

router.get('/systems', genericRead, asyncHandler(listSystems));
router.post('/systems', genericWrite, auditRequest('system-master'), asyncHandler(createSystem));
router.patch('/systems/:id', genericWrite, auditRequest('system-master'), asyncHandler(updateSystem));
router.post('/systems/:id/approve', adminOnly, auditRequest('system-master'), asyncHandler(approveSystem));

router.get('/subsystems', genericRead, asyncHandler(listSubsystems));
router.post('/subsystems', genericWrite, auditRequest('subsystem-master'), asyncHandler(createSubsystem));
router.patch('/subsystems/:id', genericWrite, auditRequest('subsystem-master'), asyncHandler(updateSubsystem));
router.delete('/subsystems/:id', genericWrite, auditRequest('subsystem-master'), asyncHandler(deleteSubsystem));
router.post('/subsystems/:id/approve', adminOnly, auditRequest('subsystem-master'), asyncHandler(approveSubsystem));

router.get('/health-conditions', genericRead, asyncHandler(listHealthConditions));
router.post('/health-conditions', adminOnly, auditRequest('health-condition-master'), asyncHandler(createHealthCondition));
router.patch('/health-conditions/:id', adminOnly, auditRequest('health-condition-master'), asyncHandler(updateHealthCondition));
router.post('/health-conditions/:id/approve', adminOnly, auditRequest('health-condition-master'), asyncHandler(approveHealthCondition));

export default router;
