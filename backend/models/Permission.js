import mongoose from 'mongoose';
import { ALL_PERMISSIONS } from '../config/permissions.js';

const permissionSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, enum: ALL_PERMISSIONS },
  description: { type: String, trim: true, default: '' },
});

export default mongoose.model('Permission', permissionSchema);
