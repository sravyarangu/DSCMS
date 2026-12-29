import mongoose from 'mongoose';
import { ITEM_TYPES } from './Item.js';

const receiptItemSchema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  itemCode: { type: String, required: true, trim: true },
  itemDescription: { type: String, required: true, trim: true },
  unitOfMeasure: { type: String, required: true, trim: true },
  quantity: {
    type: Number,
    required: true,
    min: 0.000001,
    validate: {
      validator(value) { return this.type !== 'Asset' || Number.isSafeInteger(value); },
      message: 'Asset receipt quantities must be positive whole numbers.',
    },
  },
  type: { type: String, required: true, enum: ITEM_TYPES },
  storageLocation: { type: mongoose.Schema.Types.ObjectId, ref: 'StorageLocation', required: true },
  storageLocationName: { type: String, required: true, trim: true },
  remarks: { type: String, trim: true, maxlength: 2000, default: '' },
}, { _id: true });

const receiptSchema = new mongoose.Schema({
  receiptId: { type: String, required: true, unique: true, index: true },
  receiptDate: { type: Date, required: true },
  purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true, index: true },
  rvNumber: { type: String, trim: true, maxlength: 100, default: '' },
  rvDate: { type: Date },
  pcNumber: { type: String, trim: true, maxlength: 100, default: '' },
  pcDate: { type: Date },
  remarks: { type: String, trim: true, maxlength: 4000, default: '' },
  items: { type: [receiptItemSchema], default: [] },
  status: { type: String, required: true, enum: ['Draft', 'Submitted', 'Pending Approval', 'Approved', 'Rejected', 'Returned for Correction', 'Posted', 'Reversed'], default: 'Draft', index: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  submittedAt: { type: Date },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date },
  approvalRemarks: { type: String, trim: true, maxlength: 2000, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

receiptSchema.index({ createdAt: -1 });

export default mongoose.model('Receipt', receiptSchema);
