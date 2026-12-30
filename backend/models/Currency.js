import mongoose from 'mongoose';
import { isIso4217CurrencyCode } from '../utils/iso4217.js';
import { normalizeMasterDisplay, normalizeMasterValue } from '../utils/normalizeMasterValue.js';

const currencySchema = new mongoose.Schema({
  countryName: { type: String, trim: true, maxlength: 120, default: '' },
  normalizedCountryName: { type: String, trim: true, default: '' },
  code: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
    index: true,
    validate: {
      validator: isIso4217CurrencyCode,
      message: 'Currency code must be a valid ISO 4217 code.',
    },
  },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  symbol: { type: String, trim: true, maxlength: 32, default: '' },
  isActive: { type: Boolean, default: true, index: true },
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
}, { timestamps: true });

currencySchema.pre('validate', function normalizeCurrencyFields() {
  this.countryName = normalizeMasterDisplay(this.countryName);
  this.normalizedCountryName = normalizeMasterValue(this.countryName);
  this.code = String(this.code || '').trim().toUpperCase();
  this.name = normalizeMasterDisplay(this.name);
  this.symbol = normalizeMasterDisplay(this.symbol);
});

currencySchema.index({ normalizedCountryName: 1, code: 1 }, { unique: true });

export default mongoose.model('Currency', currencySchema);
