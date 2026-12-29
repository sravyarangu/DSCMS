import mongoose from 'mongoose';

const itemCategorySchema = new mongoose.Schema({
  categoryCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

export default mongoose.model('ItemCategory', itemCategorySchema);
