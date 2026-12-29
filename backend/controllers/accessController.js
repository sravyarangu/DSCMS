import bcrypt from 'bcryptjs';
import { ALL_PERMISSIONS, getPermissionsForRole } from '../config/permissions.js';
import { ROLE_LIST, ROLES } from '../config/roles.js';
import Permission from '../models/Permission.js';
import Role from '../models/Role.js';
import User from '../models/User.js';
import { getPublicUser } from '../services/authService.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

export async function listUsers(request, response) {
  const users = await User.find().sort({ name: 1 }).lean();
  return response.json({ success: true, data: { users: await Promise.all(users.map(getPublicUser)) } });
}

export async function createUser(request, response) {
  const { userId, name, email, password, role, section = '' } = request.body;
  if (![userId, name, email, password, role].every((value) => typeof value === 'string' && value.trim())) {
    throw httpError('User ID, name, email, password, and role are required.', 400);
  }
  if (password.length < 12) throw httpError('Passwords must contain at least 12 characters.', 400);
  if (!ROLE_LIST.includes(role)) throw httpError('Select a valid role.', 400);
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw httpError('Enter a valid email address.', 400);
  const duplicate = await User.exists({ $or: [{ userId: userId.trim() }, { email: normalizedEmail }] });
  if (duplicate) throw httpError('A user with that User ID or email already exists.', 409);

  const user = await User.create({
    userId: userId.trim(),
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: await bcrypt.hash(password, 12),
    role,
    section: section.trim(),
    isActive: true,
    createdBy: request.user._id,
    updatedBy: request.user._id,
  });
  return response.status(201).json({ success: true, data: { user: await getPublicUser(user) } });
}

export async function updateUser(request, response) {
  const user = await User.findById(request.params.id);
  if (!user) throw httpError('User not found.', 404);
  if (user.id === request.user.id) throw httpError('Administrators cannot change their own role or account status.', 409);

  const { role, isActive, section } = request.body;
  if (role !== undefined && !ROLE_LIST.includes(role)) throw httpError('Select a valid role.', 400);
  if (isActive !== undefined && typeof isActive !== 'boolean') throw httpError('Account status must be a boolean.', 400);
  if (section !== undefined && typeof section !== 'string') throw httpError('Section must be a string.', 400);
  if (user.role === ROLES.ADMINISTRATIVE && (role && role !== ROLES.ADMINISTRATIVE || isActive === false)) {
    const remainingAdmins = await User.countDocuments({
      _id: { $ne: user._id },
      role: ROLES.ADMINISTRATIVE,
      isActive: true,
    });
    if (!remainingAdmins) throw httpError('At least one active administrative account must remain.', 409);
  }

  if (role !== undefined) user.role = role;
  if (isActive !== undefined) user.isActive = isActive;
  if (section !== undefined) user.section = section.trim();
  user.updatedBy = request.user._id;
  await user.save();
  return response.json({ success: true, data: { user: await getPublicUser(user) } });
}

export async function getAccessConfiguration(request, response) {
  const [storedRoles, storedPermissions] = await Promise.all([
    Role.find().lean(),
    Permission.find().sort({ name: 1 }).lean(),
  ]);
  const byName = new Map(storedRoles.map((role) => [role.name, role]));
  return response.json({
    success: true,
    data: {
      roles: ROLE_LIST.map((name) => ({
        name,
        permissions: byName.get(name)?.permissions || getPermissionsForRole(name),
      })),
      permissions: storedPermissions.length ? storedPermissions : ALL_PERMISSIONS.map((name) => ({ name })),
    },
  });
}

export async function updateRolePermissions(request, response) {
  const { role } = request.params;
  const { permissions } = request.body;
  if (!ROLE_LIST.includes(role)) throw httpError('Select a valid role.', 400);
  if (!Array.isArray(permissions) || permissions.some((permission) => !ALL_PERMISSIONS.includes(permission))) {
    throw httpError('Permissions must contain only known permission names.', 400);
  }
  const uniquePermissions = [...new Set(permissions)];
  if (role === ROLES.ADMINISTRATIVE && !['users.manage', 'permissions.manage', 'audit.view'].every((name) => uniquePermissions.includes(name))) {
    throw httpError('The Administrative role must retain user, permission, and audit management access.', 400);
  }
  const updatedRole = await Role.findOneAndUpdate(
    { name: role },
    { $set: { permissions: uniquePermissions, updatedBy: request.user._id } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
  return response.json({ success: true, data: { role: updatedRole } });
}
