import mongoose from 'mongoose';

const itemCategorySchema = new mongoose.Schema({
  categoryCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  userId: { type: String, trim: true, default: '' },
  stageId: { type: String, trim: true, default: '' },
  regStatus: { type: String, trim: true, default: '' },
  regTime: { type: Date, default: Date.now },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

export default mongoose.model('ItemCategory', itemCategorySchema);
