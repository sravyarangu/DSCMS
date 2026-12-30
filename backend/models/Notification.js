import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true, enum: ['workflow', 'inventory-alert'], index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  link: { type: String, required: true, trim: true, maxlength: 300 },
  readAt: { type: Date, default: null },
  isActive: { type: Boolean, default: true, index: true },
  dedupeKey: { type: String, trim: true, sparse: true },
  emailStatus: { type: String, enum: ['pending', 'sent', 'failed', 'not_configured'], default: 'not_configured' },
  emailError: { type: String, trim: true, maxlength: 500, default: '' },
}, { timestamps: true });

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index(
  { recipient: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } },
);

export default mongoose.model('Notification', notificationSchema);
