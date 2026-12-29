import mongoose from 'mongoose';

const approvalSchema = new mongoose.Schema({
  module: { type: String, required: true, enum: ['Receipt', 'ItemIssueRequest', 'EquipmentIssue', 'ConsumableIssue'] },
  reference: { type: mongoose.Schema.Types.ObjectId, required: true, refPath: 'module', index: true },
  action: { type: String, required: true, enum: ['submitted', 'approved', 'rejected', 'returned', 'posted'] },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  comments: { type: String, trim: true, maxlength: 2000, default: '' },
}, { timestamps: true });

approvalSchema.index({ module: 1, reference: 1, createdAt: -1 });

export default mongoose.model('Approval', approvalSchema);
