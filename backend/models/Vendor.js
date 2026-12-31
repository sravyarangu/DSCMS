import mongoose from 'mongoose';

const vendorSchema = new mongoose.Schema({
  vendorCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  vendorName: { type: String, required: true, trim: true },
  isActive: { type: Boolean, default: false, index: true },
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
}, { timestamps: true });

export default mongoose.model('Vendor', vendorSchema);
