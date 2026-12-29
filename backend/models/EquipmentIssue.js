import mongoose from 'mongoose';

const equipmentIssueLineSchema = new mongoose.Schema({
  equipment: { type: mongoose.Schema.Types.ObjectId, ref: 'Equipment', required: true },
  equipmentId: { type: String, required: true, trim: true },
  itemCode: { type: String, required: true, trim: true },
  serialNumber: { type: String, trim: true, default: '' },
}, { _id: true });

const equipmentIssueSchema = new mongoose.Schema({
  requestId: { type: String, required: true, unique: true, index: true },
  requestDate: { type: Date, required: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  section: { type: String, trim: true, default: '' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  purpose: { type: String, required: true, trim: true, maxlength: 2000 },
  remarks: { type: String, trim: true, maxlength: 4000, default: '' },
  equipment: { type: [equipmentIssueLineSchema], default: [] },
  status: { type: String, required: true, enum: ['Draft', 'Submitted', 'Pending Approval', 'Approved', 'Rejected', 'Returned for Correction', 'Posted', 'Reversed'], default: 'Draft', index: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  submittedAt: { type: Date },
  approvalRemarks: { type: String, trim: true, maxlength: 2000, default: '' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

equipmentIssueSchema.index({ createdAt: -1 });

export default mongoose.model('EquipmentIssue', equipmentIssueSchema);
