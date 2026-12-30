import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userIdentifier: { type: String, trim: true, default: '' },
  userName: { type: String, required: true, trim: true },
  role: { type: String, required: true, trim: true },
  action: { type: String, required: true, trim: true },
  module: { type: String, required: true, trim: true },
  recordId: { type: String, default: '' },
  previousValues: { type: mongoose.Schema.Types.Mixed, default: null },
  updatedValues: { type: mongoose.Schema.Types.Mixed, default: null },
  status: { type: String, required: true, trim: true },
  remarks: { type: String, trim: true, maxlength: 2000, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ module: 1, recordId: 1, createdAt: -1 });

for (const operation of ['updateOne', 'updateMany', 'deleteOne', 'deleteMany', 'findOneAndUpdate', 'findOneAndDelete']) {
  auditLogSchema.pre(operation, function preventAuditMutation(next) {
    next(new Error('Audit records are immutable.'));
  });
}

export default mongoose.model('AuditLog', auditLogSchema);
