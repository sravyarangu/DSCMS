import mongoose from 'mongoose';
import { normalizeMasterDisplay, normalizeMasterValue } from '../utils/normalizeMasterValue.js';

const systemMasterSchema = new mongoose.Schema({
  systemCode: { type: String, trim: true, uppercase: true, sparse: true, unique: true },
  systemCategory: { type: String, trim: true, default: '' },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, default: '', maxlength: 240 },
  userId: { type: String, trim: true, default: '' },
  stageId: { type: String, trim: true, default: '' },
  regStatus: { type: String, trim: true, default: '' },
  regTime: { type: Date, default: Date.now },
  normalizedName: { type: String, required: true, unique: true },
  isActive: { type: Boolean, default: true, index: true },
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
}, { timestamps: true });

systemMasterSchema.pre('validate', function normalizeSystemName() {
  this.name = normalizeMasterDisplay(this.name);
  this.normalizedName = normalizeMasterValue(this.name);
});

export default mongoose.model('SystemMaster', systemMasterSchema);
