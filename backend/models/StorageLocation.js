import mongoose from 'mongoose';
import { INVENTORY_SECTIONS } from './InventoryItem.js';

const storedFileSchema = new mongoose.Schema({
  documentId: { type: String, trim: true, maxlength: 80 },
  documentName: { type: String, trim: true, maxlength: 255 },
  filename: { type: String, trim: true, maxlength: 255 },
  mimeType: { type: String, trim: true, maxlength: 120 },
  size: { type: Number, min: 0 },
  data: { type: Buffer, select: false },
}, { _id: false });

const storageLocationSchema = new mongoose.Schema({
  locationCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  section: { type: String, required: true, enum: INVENTORY_SECTIONS },
  system: { type: String, required: true, trim: true },
  areaCode: { type: String, trim: true, default: '' },
  systemCode: { type: String, trim: true, default: '' },
  remarks: { type: String, trim: true, maxlength: 2000, default: '' },
  userId: { type: String, trim: true, default: '' },
  stageId: { type: String, trim: true, default: '' },
  regStatus: { type: String, trim: true, default: '' },
  regTime: { type: Date, default: Date.now },
  attachment: { type: storedFileSchema, default: undefined },
  itemImage: { type: storedFileSchema, default: undefined },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

export default mongoose.model('StorageLocation', storageLocationSchema);
