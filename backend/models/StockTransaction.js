import mongoose from 'mongoose';

const stockTransactionSchema = new mongoose.Schema({
  transactionType: { type: String, required: true, enum: ['receipt', 'issue', 'transfer', 'adjustment'] },
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryItem' },
  sourceReceipt: { type: mongoose.Schema.Types.ObjectId, ref: 'Receipt', index: true },
  sourceIssueRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemIssueRequest', index: true },
  sourceConsumableIssue: { type: mongoose.Schema.Types.ObjectId, ref: 'ConsumableIssue', index: true },
  itemName: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 0 },
  section: { type: String, trim: true, default: '' },
  system: { type: String, trim: true, default: '' },
  status: { type: String, required: true, enum: ['pending', 'approved', 'completed', 'rejected'], default: 'pending', index: true },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

stockTransactionSchema.index({ createdAt: -1 });

export default mongoose.model('StockTransaction', stockTransactionSchema);
