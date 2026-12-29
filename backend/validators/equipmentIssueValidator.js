import { body, param } from 'express-validator';

export const validateEquipmentIssueId = [
  param('id').isMongoId().withMessage('Equipment issue request ID is invalid.'),
];

export const validateEquipmentIssue = [
  body('requestDate').isISO8601().toDate().withMessage('Enter a valid request date.'),
  body('requestedById').isMongoId().withMessage('Select a valid requesting user.'),
  body('approvedById').isMongoId().withMessage('Select an authorized approver.'),
  body('purpose').isString().trim().notEmpty().isLength({ max: 2000 }).withMessage('Purpose is required and must be 2,000 characters or fewer.'),
  body('remarks').optional({ values: 'falsy' }).isString().trim().isLength({ max: 4000 }),
  body('equipmentIds').isArray({ max: 100 }).withMessage('Equipment selection must be a list of no more than 100 records.'),
  body('equipmentIds.*').isMongoId().withMessage('Select valid equipment records.'),
];

export const validateEquipmentIssueComments = [
  body('comments').optional({ values: 'falsy' }).isString().trim().isLength({ max: 2000 }),
];
