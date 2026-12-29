import mongoose from 'mongoose';

export const ITEM_TYPES = ['Asset', 'Consumable'];

const itemSchema = new mongoose.Schema({
  itemCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  description: { type: String, required: true, trim: true, index: 'text' },
  unitOfMeasure: { type: String, required: true, trim: true },
  itemType: { type: String, required: true, enum: ITEM_TYPES, index: true },
  mainCategory: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemCategory' },
  subcategory: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemSubcategory' },
  thresholdLevel: { type: Number, min: 0, default: 0 },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

itemSchema.index({ itemCode: 1, description: 1 });

export default mongoose.model('Item', itemSchema);
