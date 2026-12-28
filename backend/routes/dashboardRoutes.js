import { Router } from 'express';
import {
  inventoryDistribution,
  recentTransactions,
  sectionDistribution,
  summary,
} from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { USER_ROLES } from '../models/User.js';

const router = Router();
router.use(authenticate, authorizeRoles(...USER_ROLES));
router.get('/summary', asyncHandler(summary));
router.get('/inventory-distribution', asyncHandler(inventoryDistribution));
router.get('/recent-transactions', asyncHandler(recentTransactions));
router.get('/section-distribution', asyncHandler(sectionDistribution));

export default router;
