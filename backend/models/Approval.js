import mongoose from 'mongoose';
import User from './User.js';

const approvalSchema = new mongoose.Schema({
  module: { type: String, required: true, enum: ['Receipt', 'ItemIssueRequest', 'EquipmentIssue', 'ConsumableIssue'] },
  reference: { type: mongoose.Schema.Types.ObjectId, required: true, refPath: 'module', index: true },
  action: { type: String, required: true, enum: ['submitted', 'approved', 'rejected', 'returned', 'posted'] },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  actorUserId: { type: String, required: true, trim: true },
  actorName: { type: String, required: true, trim: true },
  actorRole: { type: String, required: true, trim: true },
  comments: { type: String, trim: true, maxlength: 2000, default: '' },
}, { timestamps: true });

approvalSchema.index({ module: 1, reference: 1, createdAt: -1 });

approvalSchema.pre('validate', async function snapshotActor() {
  if (this.actorUserId && this.actorName && this.actorRole) return;
  const query = User.findById(this.actor).select('userId name role');
  if (this.$session()) query.session(this.$session());
  const user = await query.lean();
  if (!user) throw new Error('Approval actor could not be found.');
  this.actorUserId = user.userId;
  this.actorName = user.name;
  this.actorRole = user.role;
});

export default mongoose.model('Approval', approvalSchema);
