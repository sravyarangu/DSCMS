import bcrypt from 'bcryptjs';
import { ALL_PERMISSIONS, getPermissionsForRole } from '../config/permissions.js';
import { ROLE_LIST, ROLES } from '../config/roles.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import SystemMaster from '../models/SystemMaster.js';
import Permission from '../models/Permission.js';
import Role from '../models/Role.js';
import User from '../models/User.js';
import ItemIssueRequest from '../models/ItemIssueRequest.js';
import { getPublicUser } from '../services/authService.js';
import { reserveSequenceRange } from '../services/counterService.js';
import { normalizeMasterValue } from '../utils/normalizeMasterValue.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function assertSystemAssignments(role, assignedSystems) {
  if ((assignedSystems.systems.length || assignedSystems.subsystems.length)
    && ![ROLES.ENGINEER, ROLES.APPROVER].includes(role)) {
    throw httpError('Only Engineers and Approvers can be assigned to systems or subsystems.', 400);
  }
}

async function validateSystemNames(assignedSystems) {
  if (!assignedSystems.systems.length && assignedSystems.subsystems.length) {
    throw httpError('Assign a system before assigning its subsystems.', 400);
  }
  if (!assignedSystems.systems.length && !assignedSystems.subsystems.length) return;
  const knownSystems = await SystemMaster.find({ isActive: true, approvalStatus: 'approved' }).select('_id name').lean();
  const systemsByName = new Map(knownSystems.map((system) => [normalizeMasterValue(system.name), system]));
  const selectedSystems = assignedSystems.systems.map((system) => systemsByName.get(normalizeMasterValue(system)));
  if (selectedSystems.some((system) => !system)) {
    throw httpError('Assigned systems must match active, approved System master records.', 400);
  }
  if (assignedSystems.subsystems.length) {
    const knownSubSystems = await SubsystemMaster.find({
      system: { $in: selectedSystems.map(({ _id }) => _id) },
      isActive: true,
      approvalStatus: 'approved',
    }).select('name').lean();
    const normalizedSubsystems = new Set(knownSubSystems.map(({ name }) => normalizeMasterValue(name)));
    if (assignedSystems.subsystems.some((subsystem) => !normalizedSubsystems.has(normalizeMasterValue(subsystem)))) {
      throw httpError('Assigned subsystems must be active, approved, and belong to one of the selected systems.', 400);
    }
  }
}

function normalizeText(value, field, { required = false, maxLength = 200, lowercase = false } = {}) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'string') throw httpError(`${field} must be a string.`, 400);
  const normalized = value.trim();
  if (required && !normalized) throw httpError(`${field} is required.`, 400);
  if (normalized.length > maxLength) throw httpError(`${field} cannot exceed ${maxLength} characters.`, 400);
  return lowercase ? normalized.toLowerCase() : normalized;
}

function normalizeStringList(value, field) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 100 || value.some((entry) => (
    typeof entry !== 'string' || !entry.trim() || entry.trim().length > 120
  ))) {
    throw httpError(`${field} must be a list of non-empty names no longer than 120 characters.`, 400);
  }
  return [...new Set(value.map((entry) => entry.trim()))];
}

async function generateUserId(role) {
  const prefixes = {
    [ROLES.ADMINISTRATIVE]: 'ADM',
    [ROLES.SUPERVISOR]: 'SUP',
    [ROLES.ENGINEER]: 'ENG',
    [ROLES.APPROVER]: 'APP',
    [ROLES.AUDITOR]: 'AUD',
  };
  const prefix = prefixes[role];
  if (!prefix) throw httpError('Select a valid role before generating a User ID.', 400);
  while (true) {
    const sequence = await reserveSequenceRange(`user-id:${prefix}`);
    const userId = `${prefix}${String(sequence).padStart(3, '0')}`;
    if (!await User.exists({ userId })) return userId;
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listUsers(request, response) {
  const filter = {};
  if (request.query.search !== undefined && typeof request.query.search !== 'string') {
    throw httpError('Search must be a string.', 400);
  }
  const search = (request.query.search || '').trim();
  if (search.length > 100) throw httpError('Search must be 100 characters or fewer.', 400);
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { userId: expression },
      { name: expression },
      { role: expression },
      { username: expression },
    ];
  }
  if (request.query.role) {
    if (!ROLE_LIST.includes(request.query.role)) throw httpError('Select a valid role filter.', 400);
    filter.role = request.query.role;
  }
  if (request.query.department) {
    if (typeof request.query.department !== 'string' || request.query.department.length > 120) {
      throw httpError('Department filter must be a valid department name.', 400);
    }
    filter.$and = [...(filter.$and || []), {
      $or: [{ department: request.query.department }, { section: request.query.department }],
    }];
  }
  if (request.query.system) {
    if (typeof request.query.system !== 'string' || request.query.system.length > 120) {
      throw httpError('System filter must be a valid system name.', 400);
    }
    filter.assignedSystems = request.query.system;
  }
  const users = await User.find(filter).sort({ name: 1 }).lean();
  return response.json({ success: true, data: { users: await Promise.all(users.map(getPublicUser)) } });
}

export async function getUserOptions(request, response) {
  const [departments, legacySections, systems] = await Promise.all([
    User.distinct('department'),
    User.distinct('section'),
    SystemMaster.find({ isActive: true, approvalStatus: 'approved' }).select('_id name').sort({ name: 1 }).lean(),
  ]);
  const subsystems = systems.length
    ? await SubsystemMaster.find({
      system: { $in: systems.map(({ _id }) => _id) },
      isActive: true,
      approvalStatus: 'approved',
    }).select('system name').lean()
    : [];
  const subsystemsBySystem = new Map();
  for (const subsystem of subsystems) {
    const systemId = String(subsystem.system);
    if (!subsystemsBySystem.has(systemId)) subsystemsBySystem.set(systemId, []);
    subsystemsBySystem.get(systemId).push(subsystem.name);
  }
  return response.json({
    success: true,
    data: {
      departments: [...new Set([...departments, ...legacySections].filter((value) => typeof value === 'string' && value.trim()))].sort(),
      systems: systems.map((system) => ({
        id: String(system._id),
        name: system.name,
        subsystems: [...new Set(subsystemsBySystem.get(String(system._id)) || [])].sort(),
      })),
      roles: ROLE_LIST,
    },
  });
}

export async function createUser(request, response) {
  const body = request.body;
  const role = normalizeText(body.role, 'Role', { required: true });
  if (!ROLE_LIST.includes(role)) throw httpError('Select a valid role.', 400);
  const name = normalizeText(body.name, 'Name', { required: true, maxLength: 160 });
  const email = normalizeText(body.email, 'Email', { required: true, maxLength: 254, lowercase: true });
  const password = body.password;
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw httpError('Passwords must contain between 12 and 128 characters.', 400);
  }
  const requestedUserId = normalizeText(body.userId, 'User ID', { maxLength: 80 });
  const userId = requestedUserId || await generateUserId(role);
  const username = normalizeText(body.username || userId, 'Username', { required: true, maxLength: 100, lowercase: true });
  if (/\s/.test(username)) throw httpError('Username cannot contain whitespace.', 400);
  const employeeId = normalizeText(body.employeeId, 'Employee ID', { maxLength: 80 }) || undefined;
  const department = normalizeText(body.department ?? body.section ?? '', 'Department', { maxLength: 120 });
  const designation = normalizeText(body.designation ?? '', 'Designation', { maxLength: 120 });
  const phone = normalizeText(body.phone ?? '', 'Phone', { maxLength: 32 });
  if (phone && !/^\+?[0-9\s()-]{7,32}$/.test(phone)) throw httpError('Enter a valid contact number.', 400);
  const assignedSystems = normalizeStringList(body.assignedSystems, 'Assigned systems') || [];
  const assignedSubSystems = normalizeStringList(body.assignedSubSystems, 'Assigned subsystems') || [];
  assertSystemAssignments(role, { systems: assignedSystems, subsystems: assignedSubSystems });
  await validateSystemNames({ systems: assignedSystems, subsystems: assignedSubSystems });
  const normalizedEmail = email;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw httpError('Enter a valid email address.', 400);
  if (body.isActive !== undefined && typeof body.isActive !== 'boolean') throw httpError('Account status must be a boolean.', 400);
  const normalizedEmployeeId = employeeId || undefined;
  const duplicateCriteria = [{ userId }, { username }, { email: normalizedEmail }];
  if (normalizedEmployeeId) duplicateCriteria.push({ employeeId: normalizedEmployeeId });
  if (await User.exists({ $or: duplicateCriteria })) {
    throw httpError('A user with that User ID, username, email, or employee ID already exists.', 409);
  }

  let user;
  try {
    [user] = await User.create([{
      userId,
      username,
      name,
      email: normalizedEmail,
      employeeId: normalizedEmployeeId,
      department,
      section: department,
      designation,
      phone,
      passwordHash: await bcrypt.hash(password, 12),
      role,
      assignedSystems,
      assignedSubSystems,
      isActive: body.isActive ?? true,
      createdBy: request.user._id,
      updatedBy: request.user._id,
    }]);
  } catch (error) {
    if (error.code === 11000) throw httpError('A user with that User ID, username, email, or employee ID already exists.', 409);
    throw error;
  }
  return response.status(201).json({ success: true, data: { user: await getPublicUser(user) } });
}

export async function updateUser(request, response) {
  const user = await User.findById(request.params.id);
  if (!user) throw httpError('User not found.', 404);

  const body = request.body;
  const { role, isActive } = body;
  if (user.role === ROLES.ENGINEER
    && (isActive === false || role !== undefined && role !== ROLES.ENGINEER)
    && await ItemIssueRequest.exists({ approvedBy: user._id, status: 'Pending Approval' })) {
    throw httpError('This Engineer is the assigned Custodian on pending Item Requests. Resolve those requests before deactivating or changing the role.', 409);
  }
  if (user.id === request.user.id
    && (role !== undefined && role !== user.role || isActive !== undefined && isActive !== user.isActive)) {
    throw httpError('Administrators cannot change their own role or account status.', 409);
  }
  if (role !== undefined && !ROLE_LIST.includes(role)) throw httpError('Select a valid role.', 400);
  if (isActive !== undefined && typeof isActive !== 'boolean') throw httpError('Account status must be a boolean.', 400);
  const stringFields = {
    userId: ['User ID', 80],
    name: ['Name', 160],
    username: ['Username', 100],
    email: ['Email', 254],
    employeeId: ['Employee ID', 80],
    department: ['Department', 120],
    section: ['Department', 120],
    designation: ['Designation', 120],
    phone: ['Phone', 32],
  };
  const values = {};
  for (const [field, [label, maxLength]] of Object.entries(stringFields)) {
    if (body[field] !== undefined) values[field] = normalizeText(body[field], label, { maxLength, lowercase: ['username', 'email'].includes(field) });
  }
  if (values.department !== undefined && values.section === undefined) values.section = values.department;
  if (values.section !== undefined && values.department === undefined) values.department = values.section;
  if (values.phone && !/^\+?[0-9\s()-]{7,32}$/.test(values.phone)) throw httpError('Enter a valid contact number.', 400);
  if (values.username && /\s/.test(values.username)) throw httpError('Username cannot contain whitespace.', 400);
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) throw httpError('Enter a valid email address.', 400);
  if (values.userId === '') throw httpError('User ID cannot be empty.', 400);
  if (values.name === '') throw httpError('Name cannot be empty.', 400);
  if (values.username === '') values.username = (values.userId || user.userId).toLowerCase();
  if (values.email === '') throw httpError('Email cannot be empty.', 400);
  if (values.employeeId === '') values.employeeId = undefined;

  const assignedSystems = normalizeStringList(body.assignedSystems, 'Assigned systems');
  const assignedSubSystems = normalizeStringList(body.assignedSubSystems, 'Assigned subsystems');
  assertSystemAssignments(role || user.role, {
    systems: assignedSystems ?? user.assignedSystems ?? [],
    subsystems: assignedSubSystems ?? user.assignedSubSystems ?? [],
  });
  if (assignedSystems !== undefined || assignedSubSystems !== undefined) {
    await validateSystemNames({
      systems: assignedSystems ?? user.assignedSystems ?? [],
      subsystems: assignedSubSystems ?? user.assignedSubSystems ?? [],
    });
  }
  if (body.password !== undefined && body.password !== '') {
    if (typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 128) {
      throw httpError('Passwords must contain between 12 and 128 characters.', 400);
    }
    values.passwordHash = await bcrypt.hash(body.password, 12);
  }
  const duplicateCriteria = [];
  for (const field of ['userId', 'username', 'email', 'employeeId']) {
    if (values[field]) duplicateCriteria.push({ [field]: values[field] });
  }
  if (duplicateCriteria.length && await User.exists({ _id: { $ne: user._id }, $or: duplicateCriteria })) {
    throw httpError('A user with that User ID, username, email, or employee ID already exists.', 409);
  }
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
  if (assignedSystems !== undefined) user.assignedSystems = assignedSystems;
  if (assignedSubSystems !== undefined) user.assignedSubSystems = assignedSubSystems;
  for (const [field, value] of Object.entries(values)) user[field] = value;
  user.updatedBy = request.user._id;
  try {
    await user.save();
  } catch (error) {
    if (error.code === 11000) throw httpError('A user with that User ID, username, email, or employee ID already exists.', 409);
    throw error;
  }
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
