import mongoose from 'mongoose';

const vendorSchema = new mongoose.Schema({
  vendorCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  vendorName: { type: String, required: true, trim: true },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

export default mongoose.model('Vendor', vendorSchema);
