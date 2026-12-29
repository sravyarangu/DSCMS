import { param, query } from 'express-validator';

export const validateItemHelpQuery = [
  query('q').optional().isString().isLength({ max: 100 }).withMessage('Item search text must be 100 characters or fewer.'),
];

export const validateItemId = [
  param('id').isMongoId().withMessage('Item ID is invalid.'),
];
