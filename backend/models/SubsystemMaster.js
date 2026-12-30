import mongoose from 'mongoose';
import { normalizeMasterDisplay, normalizeMasterValue } from '../utils/normalizeMasterValue.js';

const subsystemMasterSchema = new mongoose.Schema({
  system: { type: mongoose.Schema.Types.ObjectId, ref: 'SystemMaster', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  normalizedName: { type: String, required: true, trim: true },
  isActive: { type: Boolean, default: true, index: true },
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
}, { timestamps: true });

subsystemMasterSchema.pre('validate', function normalizeSubsystemName() {
  this.name = normalizeMasterDisplay(this.name);
  this.normalizedName = normalizeMasterValue(this.name);
});

subsystemMasterSchema.index({ system: 1, normalizedName: 1 }, { unique: true });

export default mongoose.model('SubsystemMaster', subsystemMasterSchema);
