import mongoose from 'mongoose';

const itemSubcategorySchema = new mongoose.Schema({
  subcategoryCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  itemAdmin: { type: String, trim: true, default: '' },
  userId: { type: String, trim: true, default: '' },
  stageId: { type: String, trim: true, default: '' },
  functionId: { type: String, trim: true, default: '' },
  regStatus: { type: String, trim: true, default: '' },
  regTime: { type: Date, default: Date.now },
  mainCategory: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemCategory', required: true, index: true },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

export default mongoose.model('ItemSubcategory', itemSubcategorySchema);
