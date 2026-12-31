import mongoose from 'mongoose';

const areaSchema = new mongoose.Schema({
  areaCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
  description: { type: String, required: true, trim: true, maxlength: 240 },
  userId: { type: String, trim: true, default: '' },
  stageId: { type: String, trim: true, default: '' },
  regStatus: { type: String, trim: true, default: '' },
  regTime: { type: Date, default: Date.now },
}, { timestamps: true });

export default mongoose.model('Area', areaSchema);
