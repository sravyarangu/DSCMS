import { body, validationResult } from 'express-validator';

export const validateLogin = [
  body('userId').isString().trim().notEmpty().withMessage('User ID is required.'),
  body('password').isString().notEmpty().withMessage('Password is required.'),
];

export const validateForgotPassword = [
  body('email').isEmail().withMessage('Enter a valid email address.').normalizeEmail(),
];

export const validateResetPassword = [
  body('token').isHexadecimal().isLength({ min: 64, max: 64 }).withMessage('Reset token is invalid.'),
  body('password').isString().isLength({ min: 12, max: 128 }).withMessage('Password must be between 12 and 128 characters.'),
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
