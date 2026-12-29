import { body, param } from 'express-validator';

export const validateConsumableIssueId = [
  param('id').isMongoId().withMessage('Consumable issue request ID is invalid.'),
];

export const validateConsumableIssue = [
  body('requestDate').isISO8601().toDate().withMessage('Enter a valid request date.'),
  body('requestedById').isMongoId().withMessage('Select a valid requesting user.'),
  body('approvedById').isMongoId().withMessage('Select an authorized approver.'),
  body('itemId').isMongoId().withMessage('Select a valid consumable item.'),
  body('quantity').isFloat({ gt: 0 }).withMessage('Issue quantity must be greater than zero.'),
  body('purpose').isString().trim().notEmpty().isLength({ max: 2000 }).withMessage('Purpose is required and must be 2,000 characters or fewer.'),
  body('remarks').optional({ values: 'falsy' }).isString().trim().isLength({ max: 4000 }),
];

export const validateConsumableIssueComments = [
  body('comments').optional({ values: 'falsy' }).isString().trim().isLength({ max: 2000 }),
];
