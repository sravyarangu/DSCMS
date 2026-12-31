import mongoose from 'mongoose';

export const INVENTORY_SECTIONS = ['Process', 'Instrumentation', 'Control System'];
export const ITEM_CLASSIFICATIONS = ['in_service', 'spare_consumable'];

const inventoryItemSchema = new mongoose.Schema({
  section: { type: String, required: true, trim: true, enum: INVENTORY_SECTIONS },
  system: { type: String, required: true, trim: true },
  subsystem: { type: String, trim: true, default: '' },
  itemName: { type: String, required: true, trim: true },
  classification: { type: String, required() { return !this.importId; }, enum: ITEM_CLASSIFICATIONS },
  tagNumber: { type: String, trim: true, default: '' },
  serialNumber: { type: String, trim: true, default: '' },
  modelNumber: { type: String, trim: true, default: '' },
  manufacturer: { type: String, trim: true, default: '' },
  location: { type: String, trim: true, default: '' },
  sNo: { type: String, trim: true, default: '' },
  interlockPart: { type: String, trim: true, default: '' },
  serviceClassification: { type: String, trim: true, default: '' },
  srNo: { type: String, trim: true, default: '' },
  yearOfMfg: { type: String, trim: true, default: '' },
  yearOfInstallation: { type: String, trim: true, default: '' },
  serviceShelfLife: { type: String, trim: true, default: '' },
  poRef: { type: String, trim: true, default: '' },
  description: { type: String, trim: true, default: '' },
  firmwareVersion: { type: String, trim: true, default: '' },
  qty: { type: Number, min: 0 },
  spares: { type: String, trim: true, default: '' },
  installedQty: { type: Number, min: 0 },
  spareQty: { type: Number, min: 0 },
  minimumSpareQty: { type: Number, min: 0 },
  healthConditionStatus: { type: String, trim: true, default: '' },
  healthConditionUpdatedAt: { type: Date },
  healthConditionUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  remarks: { type: String, trim: true, default: '' },
  customFields: { type: Map, of: String, default: {} },
  sectionVariant: { type: String, enum: ['standard', 'sectionIII'] },
  importId: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryImport', index: true },
  recordFingerprint: { type: String, trim: true },
  importedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  masterItem: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', index: true },
  storageLocation: { type: mongoose.Schema.Types.ObjectId, ref: 'StorageLocation', index: true },
  availableQuantity: { type: Number, min: 0, default: 0 },
  reservedQuantity: { type: Number, min: 0, default: 0 },
  minimumStock: { type: Number, min: 0, default: 0 },
  reorderLevel: { type: Number, min: 0, default: null },
  healthCondition: { type: String, trim: true, default: '' },
  custodian: { type: String, trim: true, default: '' },
  custodianUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  custodianUserId: { type: String, trim: true, default: '' },
  custodianName: { type: String, trim: true, default: '' },
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved', index: true },
}, { timestamps: true });

inventoryItemSchema.index({ section: 1, system: 1 });
inventoryItemSchema.index({ classification: 1, approvalStatus: 1 });
inventoryItemSchema.index({ recordFingerprint: 1 }, { unique: true, sparse: true });
inventoryItemSchema.index({ section: 1, system: 1, subsystem: 1, importId: 1 });
inventoryItemSchema.index(
  { masterItem: 1, storageLocation: 1 },
  { unique: true, partialFilterExpression: { masterItem: { $exists: true }, storageLocation: { $exists: true } } },
);

export default mongoose.model('InventoryItem', inventoryItemSchema);
