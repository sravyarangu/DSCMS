import mongoose from 'mongoose';
import { ITEM_TYPES } from './Item.js';

const requestItemSchema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  itemCode: { type: String, required: true, trim: true },
  itemDescription: { type: String, required: true, trim: true },
  thresholdLevel: { type: Number, min: 0, required: true },
  stockLevel: { type: Number, min: 0, required: true },
  reservedStock: { type: Number, min: 0, required: true },
  unitOfMeasure: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 0.000001 },
  need: { type: String, required: true, enum: ['Replacement', 'Consumables', 'Others'] },
  itemType: { type: String, required: true, enum: ITEM_TYPES },
  remarks: { type: String, trim: true, maxlength: 2000, default: '' },
}, { _id: true });

const itemIssueRequestSchema = new mongoose.Schema({
  requestId: { type: String, required: true, unique: true, index: true },
  requestDate: { type: Date, required: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  section: { type: String, trim: true, default: '' },
  system: { type: String, trim: true, default: '' },
  subsystem: { type: String, trim: true, default: '' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  purpose: { type: String, required: true, trim: true, maxlength: 2000 },
  remarks: { type: String, trim: true, maxlength: 4000, default: '' },
  items: { type: [requestItemSchema], default: [] },
  status: { type: String, required: true, enum: ['Draft', 'Submitted', 'Pending Approval', 'Approved', 'Rejected', 'Returned for Correction', 'Posted', 'Reversed'], default: 'Draft', index: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  submittedAt: { type: Date },
  approvalRemarks: { type: String, trim: true, maxlength: 2000, default: '' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

itemIssueRequestSchema.index({ createdAt: -1 });

export default mongoose.model('ItemIssueRequest', itemIssueRequestSchema);
