import mongoose from 'mongoose';

export const USER_ROLES = ['Administrative', 'Engineer', 'Supervisor', 'Read-only/Auditor'];

const userSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, trim: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: USER_ROLES },
  section: { type: String, trim: true, default: '' },
  isActive: { type: Boolean, default: true, index: true },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
}, { timestamps: true });

export default mongoose.model('User', userSchema);
