import { body, param } from 'express-validator';

export const validateItemIssueRequestId = [
  param('id').isMongoId().withMessage('Item request ID is invalid.'),
];

export const validateItemIssueRequest = [
  body('requestDate').isISO8601().toDate().withMessage('Enter a valid request date.'),
  body('requestedById').isMongoId().withMessage('Select a valid requesting user.'),
  body('system').isString().trim().notEmpty().isLength({ max: 120 }).withMessage('Select a System.'),
  body('subsystem').isString().trim().notEmpty().isLength({ max: 120 }).withMessage('Select a Subsystem.'),
  body('custodianId').optional({ values: 'falsy' }).isMongoId().withMessage('Select a valid custodian.'),
  body('purpose').isString().trim().notEmpty().isLength({ max: 2000 }).withMessage('Purpose is required and must be 2,000 characters or fewer.'),
  body('remarks').optional({ values: 'falsy' }).isString().trim().isLength({ max: 4000 }),
  body('items').isArray({ max: 100 }).withMessage('Request items must be a list of no more than 100 lines.'),
  body('items.*.itemId').isMongoId().withMessage('Select a valid item for every request line.'),
  body('items.*.quantity').isFloat({ gt: 0 }).withMessage('Requested quantities must be greater than zero.'),
  body('items.*.need').isIn(['Replacement', 'Consumables', 'Others']).withMessage('Select a valid need.'),
  body('items.*.remarks').optional({ values: 'falsy' }).isString().trim().isLength({ max: 2000 }),
];

export const validateItemIssueComments = [
  body('comments').optional({ values: 'falsy' }).isString().trim().isLength({ max: 2000 }),
];
