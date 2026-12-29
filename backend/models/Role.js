import mongoose from 'mongoose';
import { ROLE_LIST } from '../config/roles.js';

const roleSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, enum: ROLE_LIST },
  permissions: { type: [String], required: true, default: [] },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

export default mongoose.model('Role', roleSchema);
