import mongoose from 'mongoose';

const equipmentSchema = new mongoose.Schema({
  equipmentId: { type: String, required: true, unique: true, index: true },
  purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true, index: true },
  receipt: { type: mongoose.Schema.Types.ObjectId, ref: 'Receipt', required: true, index: true },
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
  itemCode: { type: String, required: true, trim: true },
  storageLocation: { type: mongoose.Schema.Types.ObjectId, ref: 'StorageLocation', required: true },
  make: { type: String, trim: true },
  serialNumber: { type: String, trim: true },
  warrantyDate: { type: Date },
  mainCategory: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemCategory' },
  subcategory: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemSubcategory' },
  model: { type: String, trim: true },
  partNumber: { type: String, trim: true },
  itemCondition: { type: String, enum: ['Good', 'Bad'] },
  remarks: { type: String, trim: true },
  count: { type: Number, min: 1, default: 1 },
  status: { type: String, required: true, enum: ['Available', 'Issued'], default: 'Available', index: true },
  currentEquipmentIssue: { type: mongoose.Schema.Types.ObjectId, ref: 'EquipmentIssue' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

equipmentSchema.index({ serialNumber: 1 }, { unique: true, sparse: true });

export default mongoose.model('Equipment', equipmentSchema);
