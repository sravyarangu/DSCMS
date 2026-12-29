import { body, param } from 'express-validator';

export const validateReceiptId = [
  param('id').isMongoId().withMessage('Receipt ID is invalid.'),
];

export const validateReceipt = [
  body('receiptDate').isISO8601().toDate().withMessage('Enter a valid receipt date.'),
  body('purchaseOrderId').isMongoId().withMessage('Select a valid purchase order.'),
  body('rvNumber').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
  body('rvDate').optional({ values: 'falsy' }).isISO8601().toDate().withMessage('Enter a valid R.V. Date.'),
  body('pcNumber').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
  body('pcDate').optional({ values: 'falsy' }).isISO8601().toDate().withMessage('Enter a valid P.C. Date.'),
  body('remarks').optional({ values: 'falsy' }).isString().trim().isLength({ max: 4000 }),
  body('items').isArray({ max: 500 }).withMessage('Receipt items must be a list of no more than 500 items.'),
  body('items.*.itemId').isMongoId().withMessage('Select a valid item for every receipt line.'),
  body('items.*.storageLocationId').isMongoId().withMessage('Select a valid storage location for every receipt line.'),
  body('items.*.quantity').isFloat({ gt: 0 }).withMessage('Every receipt item quantity must be greater than zero.'),
  body('items.*.remarks').optional({ values: 'falsy' }).isString().trim().isLength({ max: 2000 }),
];

export const validateApprovalComments = [
  body('comments').optional({ values: 'falsy' }).isString().trim().isLength({ max: 2000 }),
];
