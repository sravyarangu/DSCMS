import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema({
  filename: { type: String, required: true, trim: true, maxlength: 255 },
  mimeType: { type: String, required: true, enum: ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'] },
  size: { type: Number, required: true, min: 1 },
  data: { type: Buffer, required: true, select: false },
}, { _id: false });

const purchaseOrderSchema = new mongoose.Schema({
  poNumber: { type: String, required: true, unique: true, trim: true, index: true, maxlength: 100 },
  itemDescription: { type: String, required: true, trim: true, maxlength: 2000 },
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
  currency: { type: mongoose.Schema.Types.ObjectId, ref: 'Currency', required: true },
  indenter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, required: true, enum: ['Active', 'Closed'], default: 'Active', index: true },
  attachment: { type: attachmentSchema, default: undefined },
  poDate: { type: Date, required: true },
  procurementMode: { type: String, required: true, enum: ['Local', 'FE'] },
  poAmountTot: {
    type: Number,
    min: 0,
    required() { return this.procurementMode === 'Local'; },
    validate: {
      validator(value) { return this.procurementMode !== 'FE' || value == null; },
      message: 'PO Amount (TOT) must be empty when FE is selected.',
    },
  },
  poAmountFe: {
    type: Number,
    min: 0,
    required() { return this.procurementMode === 'FE'; },
    validate: {
      validator(value) { return this.procurementMode !== 'Local' || value == null; },
      message: 'PO Amount (FE) must be empty when Local is selected.',
    },
  },
  deliveryDate: { type: Date, required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

purchaseOrderSchema.index({ poDate: -1 });

export default mongoose.model('PurchaseOrder', purchaseOrderSchema);
