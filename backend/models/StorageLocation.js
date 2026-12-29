import mongoose from 'mongoose';
import { INVENTORY_SECTIONS } from './InventoryItem.js';

const storageLocationSchema = new mongoose.Schema({
  locationCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  section: { type: String, required: true, enum: INVENTORY_SECTIONS },
  system: { type: String, required: true, trim: true },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

export default mongoose.model('StorageLocation', storageLocationSchema);
