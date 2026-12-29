import { body, param } from 'express-validator';

const requiredText = (field, label, maxLength) => (
  body(field).isString().trim().notEmpty().withMessage(`${label} is required.`)
    .isLength({ max: maxLength }).withMessage(`${label} must be ${maxLength} characters or fewer.`)
);

function amountForMode(field, mode) {
  return body(field).custom((value, { req }) => {
    if (req.body.procurementMode !== mode) {
      if (value !== undefined && value !== '') throw new Error(`PO Amount (${mode === 'Local' ? 'TOT' : 'FE'}) must be empty for the selected procurement mode.`);
      return true;
    }
    if (value === undefined || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
      throw new Error(`A valid non-negative PO Amount (${mode === 'Local' ? 'TOT' : 'FE'}) is required.`);
    }
    return true;
  });
}

export const validatePurchaseOrderId = [
  param('id').isMongoId().withMessage('Purchase order ID is invalid.'),
];

export const validatePurchaseOrder = [
  requiredText('poNumber', 'PO Number', 100),
  requiredText('itemDescription', 'PO Item Description', 2000),
  body('vendorId').isMongoId().withMessage('Select a valid vendor.'),
  body('currencyId').isMongoId().withMessage('Select a valid currency.'),
  body('indenterId').isMongoId().withMessage('Select a valid indenter.'),
  body('status').isIn(['Active', 'Closed']).withMessage('Status must be Active or Closed.'),
  body('poDate').isISO8601().toDate().withMessage('Enter a valid PO Date.'),
  body('procurementMode').isIn(['Local', 'FE']).withMessage('Select Local or FE.'),
  amountForMode('poAmountTot', 'Local'),
  amountForMode('poAmountFe', 'FE'),
  body('deliveryDate').isISO8601().toDate().withMessage('Enter a valid Delivery Date.'),
];
