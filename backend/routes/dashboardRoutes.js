import { Router } from 'express';
import {
  inventoryDistribution,
  recentTransactions,
  sectionDistribution,
  summary,
} from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizePermission } from '../middleware/roleMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const canViewDashboard = authorizePermission('dashboard', 'view');
router.use(authenticate, canViewDashboard);
router.get('/summary', asyncHandler(summary));
router.get('/inventory-distribution', asyncHandler(inventoryDistribution));
router.get('/recent-transactions', asyncHandler(recentTransactions));
router.get('/section-distribution', asyncHandler(sectionDistribution));

export default router;
