import mongoose from 'mongoose';

const consumableIssueSchema = new mongoose.Schema({
  requestId: { type: String, required: true, unique: true, index: true },
  requestDate: { type: Date, required: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  section: { type: String, trim: true, default: '' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
  itemCode: { type: String, required: true, trim: true },
  itemDescription: { type: String, required: true, trim: true },
  unitOfMeasure: { type: String, required: true, trim: true },
  availableStock: { type: Number, min: 0, required: true },
  reservedStock: { type: Number, min: 0, required: true },
  quantity: { type: Number, required: true, min: 0.000001 },
  purpose: { type: String, required: true, trim: true, maxlength: 2000 },
  remarks: { type: String, trim: true, maxlength: 4000, default: '' },
  status: { type: String, required: true, enum: ['Draft', 'Submitted', 'Pending Approval', 'Approved', 'Rejected', 'Returned for Correction', 'Posted', 'Reversed'], default: 'Draft', index: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  submittedAt: { type: Date },
  approvalRemarks: { type: String, trim: true, maxlength: 2000, default: '' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

consumableIssueSchema.index({ createdAt: -1 });

export default mongoose.model('ConsumableIssue', consumableIssueSchema);
