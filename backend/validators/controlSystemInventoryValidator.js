import { body, param } from 'express-validator';

export const validateImportedInventoryHealthCondition = [
  param('id').isMongoId().withMessage('Inventory record ID is invalid.'),
  body('healthConditionStatus')
    .isString()
    .trim()
    .notEmpty()
    .isLength({ max: 120 })
    .withMessage('Select a health condition no longer than 120 characters.'),
];
