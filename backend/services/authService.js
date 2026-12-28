import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import User from '../models/User.js';

export async function verifyCredentials(userId, password) {
  const user = await User.findOne({ userId }).select('+passwordHash');
  if (!user || !user.isActive) return null;
  if (!await bcrypt.compare(password, user.passwordHash)) return null;
  return user;
}

export function toPublicUser(user) {
  return {
    id: user.id,
    userId: user.userId,
    name: user.name,
    email: user.email,
    role: user.role,
    section: user.section,
  };
}

export function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
