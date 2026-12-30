import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import User from '../models/User.js';
import Role from '../models/Role.js';
import { getPermissionsForRole } from '../config/permissions.js';

export async function verifyCredentials(identifier, password) {
  const normalizedIdentifier = identifier.trim();
  const user = await User.findOne({
    $or: [
      { userId: normalizedIdentifier },
      { username: normalizedIdentifier.toLowerCase() },
    ],
  }).select('+passwordHash');
  if (!user || !user.isActive) return null;
  if (!await bcrypt.compare(password, user.passwordHash)) return null;
  return user;
}

export function toPublicUser(user) {
  return {
    id: String(user._id || user.id),
    userId: user.userId,
    name: user.name,
    username: user.username || user.userId,
    email: user.email,
    role: user.role,
    department: user.department || user.section || '',
    section: user.section || user.department || '',
    assignedSystems: user.assignedSystems || [],
    assignedSubSystems: user.assignedSubSystems || [],
    employeeId: user.employeeId || '',
    designation: user.designation || '',
    phone: user.phone || '',
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    permissions: user.permissions || getPermissionsForRole(user.role),
  };
}

export async function getPublicUser(user) {
  const role = await Role.findOne({ name: user.role }).select('permissions').lean();
  const data = typeof user.toObject === 'function' ? user.toObject() : user;
  return toPublicUser({ ...data, permissions: role?.permissions });
}

export function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
