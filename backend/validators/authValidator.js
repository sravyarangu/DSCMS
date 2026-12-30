import { body, validationResult } from 'express-validator';
import { isStrongPassword } from '../utils/passwordPolicy.js';

export const validateLogin = [
  body('userId').isString().trim().notEmpty().withMessage('User ID or username is required.'),
  body('password').isString().notEmpty().withMessage('Password is required.'),
];

export const validateForgotPassword = [
  body('email').isEmail().withMessage('Enter a valid email address.').normalizeEmail(),
];

export const validateResetPassword = [
  body('token').isHexadecimal().isLength({ min: 64, max: 64 }).withMessage('Reset token is invalid.'),
  body('password').custom(isStrongPassword).withMessage('Use 12–128 characters with uppercase, lowercase, a number, and a symbol.'),
];

export const validateChangePassword = [
  body('currentPassword').isString().notEmpty().withMessage('Current password is required.'),
  body('newPassword').custom(isStrongPassword).withMessage('Use 12–128 characters with uppercase, lowercase, a number, and a symbol.'),
  body('confirmNewPassword')
    .isString()
    .custom((value, { req }) => value === req.body.newPassword)
    .withMessage('New password confirmation does not match.'),
];

export function validateRequest(request, response, next) {
  const result = validationResult(request);
  if (!result.isEmpty()) {
    return response.status(400).json({
      success: false,
      message: 'Please correct the submitted information.',
      errors: result.array().map(({ path, msg }) => ({ field: path, message: msg })),
    });
  }
  next();
}
