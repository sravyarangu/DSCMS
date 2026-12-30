import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { changePassword, forgotPassword, login, logout, me, resetPassword } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateChangePassword, validateForgotPassword, validateLogin, validateRequest, validateResetPassword } from '../validators/authValidator.js';

const router = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false });

router.post('/login', loginLimiter, validateLogin, validateRequest, asyncHandler(login));
router.post('/logout', authenticate, asyncHandler(logout));
router.get('/me', authenticate, me);
router.post('/change-password', authenticate, validateChangePassword, validateRequest, asyncHandler(changePassword));
router.post('/forgot-password', resetLimiter, validateForgotPassword, validateRequest, asyncHandler(forgotPassword));
router.post('/reset-password', resetLimiter, validateResetPassword, validateRequest, asyncHandler(resetPassword));

export default router;
