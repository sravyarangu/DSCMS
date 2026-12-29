import { body, param } from 'express-validator';

export const validateEquipmentId = [
  param('id').isMongoId().withMessage('Equipment record ID is invalid.'),
];

const equipmentDetails = [
  body('storageLocationId').isMongoId().withMessage('Select a valid storage location.'),
  body('make').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
  body('serialNumber').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
  body('warrantyDate').optional({ values: 'falsy' }).isISO8601().toDate().withMessage('Enter a valid warranty date.'),
  body('mainCategoryId').optional({ values: 'falsy' }).isMongoId().withMessage('Select a valid main category.'),
  body('subcategoryId').optional({ values: 'falsy' }).isMongoId().withMessage('Select a valid subcategory.'),
  body('model').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
  body('partNumber').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
  body('itemCondition').optional({ values: 'falsy' }).isIn(['Good', 'Bad']).withMessage('Item Condition must be Good or Bad.'),
  body('remarks').optional({ values: 'falsy' }).isString().trim().isLength({ max: 2000 }),
  body('count').isInt({ min: 1 }).toInt().withMessage('Count must be a positive whole number.'),
];

export const validateCreateEquipment = [
  body('receiptId').isMongoId().withMessage('Select a valid posted receipt.'),
  body('itemId').isMongoId().withMessage('Select a valid asset item.'),
  ...equipmentDetails,
];

export const validateUpdateEquipment = equipmentDetails;
