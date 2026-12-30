import mongoose from 'mongoose';

const rowErrorSchema = new mongoose.Schema({
  rowNumber: { type: Number, required: true, min: 1 },
  messages: { type: [String], default: [] },
}, { _id: false });

const globalWarningSchema = new mongoose.Schema({
  code: { type: String, required: true },
  message: { type: String, required: true },
  managementPath: { type: String, required: true },
  rows: { type: [Number], default: [] },
}, { _id: false });

const importAttemptSchema = new mongoose.Schema({
  attemptNumber: { type: Number, required: true, min: 1 },
  attemptedAt: { type: Date, required: true, default: Date.now },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  uploaderUserId: { type: String, required: true, trim: true },
  uploaderName: { type: String, required: true, trim: true },
  uploaderRole: { type: String, required: true, trim: true },
  totalRows: { type: Number, required: true, min: 0 },
  successfulRows: { type: Number, required: true, min: 0, default: 0 },
  failedRows: { type: Number, required: true, min: 0, default: 0 },
  errorCount: { type: Number, required: true, min: 0, default: 0 },
  status: { type: String, required: true, enum: ['imported', 'pending_approval', 'validation_failed', 'failed'] },
  rowErrors: { type: [rowErrorSchema], default: [] },
  errorsTruncated: { type: Boolean, default: false },
  globalWarnings: { type: [globalWarningSchema], default: [] },
}, { _id: false });

const inventoryImportSchema = new mongoose.Schema({
  importId: { type: String, required: true, unique: true, trim: true, index: true },
  fileHash: { type: String, required: true, unique: true, select: false },
  originalFilename: { type: String, required: true, trim: true, maxlength: 255 },
  variant: { type: String, required: true, enum: ['standard', 'sectionIII'] },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  uploaderUserId: { type: String, required: true, trim: true },
  uploaderName: { type: String, required: true, trim: true },
  uploaderRole: { type: String, required: true, trim: true },
  totalRows: { type: Number, required: true, min: 0 },
  successfulRows: { type: Number, required: true, min: 0, default: 0 },
  failedRows: { type: Number, required: true, min: 0, default: 0 },
  errorCount: { type: Number, required: true, min: 0, default: 0 },
  status: { type: String, required: true, enum: ['completed', 'imported', 'pending_approval', 'validation_failed', 'failed'], index: true },
  rowErrors: { type: [rowErrorSchema], default: [] },
  errorsTruncated: { type: Boolean, default: false },
  globalWarnings: { type: [globalWarningSchema], default: [] },
  attempts: { type: [importAttemptSchema], default: [] },
}, { timestamps: true });

inventoryImportSchema.index({ createdAt: -1 });

export default mongoose.model('InventoryImport', inventoryImportSchema);
