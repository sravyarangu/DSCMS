import mongoose from 'mongoose';
import { ROLE_LIST } from '../config/roles.js';

export const USER_ROLES = ROLE_LIST;

const userSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, trim: true, index: true },
  name: { type: String, required: true, trim: true },
  username: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    unique: true,
    sparse: true,
    maxlength: 100,
    match: /^\S+$/,
  },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: USER_ROLES },
  department: { type: String, trim: true, default: '' },
  section: { type: String, trim: true, default: '' },
  assignedSystems: { type: [String], default: [] },
  assignedSubSystems: { type: [String], default: [] },
  employeeId: { type: String, trim: true, sparse: true, unique: true },
  designation: { type: String, trim: true, default: '' },
  phone: { type: String, trim: true, default: '' },
  isActive: { type: Boolean, default: true, index: true },
  sessionVersion: { type: Number, min: 0, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
}, { timestamps: true });

userSchema.pre('validate', function synchronizeLegacyFields() {
  if (!this.username && this.userId) this.username = this.userId;
  if (!this.department && this.section) this.department = this.section;
  if (this.department) this.section = this.department;
});

export default mongoose.model('User', userSchema);
