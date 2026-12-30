import mongoose from 'mongoose';
import { normalizeMasterDisplay, normalizeMasterValue } from '../utils/normalizeMasterValue.js';

const healthConditionSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  normalizedName: { type: String, required: true, unique: true },
  isActive: { type: Boolean, default: true, index: true },
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
}, { timestamps: true });

healthConditionSchema.pre('validate', function normalizeHealthConditionName() {
  this.name = normalizeMasterDisplay(this.name);
  this.normalizedName = normalizeMasterValue(this.name);
});

export default mongoose.model('HealthCondition', healthConditionSchema);
