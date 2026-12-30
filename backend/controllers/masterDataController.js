import mongoose from 'mongoose';
import HealthCondition from '../models/HealthCondition.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import SystemMaster from '../models/SystemMaster.js';
import { normalizeMasterDisplay, normalizeMasterValue } from '../utils/normalizeMasterValue.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function normalizeName(value, label) {
  if (typeof value !== 'string') throw httpError(`${label} must be a string.`, 400);
  const name = normalizeMasterDisplay(value);
  if (!name) throw httpError(`${label} is required.`, 400);
  if (name.length > 120) throw httpError(`${label} cannot exceed 120 characters.`, 400);
  return { name, normalizedName: normalizeMasterValue(name) };
}

function validateActiveFlag(value) {
  if (value !== undefined && typeof value !== 'boolean') {
    throw httpError('Active status must be a boolean.', 400);
  }
}

function withoutNormalizedName(record) {
  if (!record) return record;
  const value = typeof record.toObject === 'function' ? record.toObject() : { ...record };
  delete value.normalizedName;
  return value;
}

function duplicateResponse(error, label) {
  if (error.code === 11000) throw httpError(`A ${label} with that name already exists.`, 409);
  throw error;
}

export async function listSystems(request, response) {
  const systems = await SystemMaster.find()
    .sort({ name: 1 })
    .select('-normalizedName -__v')
    .populate('approvedBy', 'userId name')
    .lean();
  return response.json({ success: true, data: { systems } });
}

export async function createSystem(request, response) {
  const { name, normalizedName } = normalizeName(request.body.name, 'System name');
  if (await SystemMaster.exists({ normalizedName })) throw httpError('A System with that name already exists.', 409);
  try {
    const [system] = await SystemMaster.create([{
      name,
      normalizedName,
      createdBy: request.user._id,
      updatedBy: request.user._id,
    }]);
    return response.status(201).json({ success: true, data: { system: withoutNormalizedName(system) } });
  } catch (error) {
    return duplicateResponse(error, 'System');
  }
}

export async function updateSystem(request, response) {
  const system = await SystemMaster.findById(request.params.id);
  if (!system) throw httpError('System not found.', 404);
  validateActiveFlag(request.body.isActive);
  let nameChanged = false;
  if (request.body.name !== undefined) {
    const normalized = normalizeName(request.body.name, 'System name');
    if (normalized.normalizedName !== system.normalizedName) {
      if (await SystemMaster.exists({ _id: { $ne: system._id }, normalizedName: normalized.normalizedName })) {
        throw httpError('A System with that name already exists.', 409);
      }
      system.name = normalized.name;
      system.normalizedName = normalized.normalizedName;
      nameChanged = true;
    }
  }
  if (request.body.isActive !== undefined) system.isActive = request.body.isActive;
  if (nameChanged) {
    system.approvalStatus = 'pending';
    system.approvedBy = undefined;
    system.approvedAt = undefined;
  }
  system.updatedBy = request.user._id;
  try {
    await system.save();
    return response.json({ success: true, data: { system: withoutNormalizedName(system) } });
  } catch (error) {
    return duplicateResponse(error, 'System');
  }
}

export async function approveSystem(request, response) {
  const system = await SystemMaster.findById(request.params.id);
  if (!system) throw httpError('System not found.', 404);
  if (!system.isActive) throw httpError('An inactive System cannot be approved.', 409);
  system.approvalStatus = 'approved';
  system.approvedBy = request.user._id;
  system.approvedAt = new Date();
  system.updatedBy = request.user._id;
  await system.save();
  return response.json({ success: true, data: { system: withoutNormalizedName(system) } });
}

export async function listSubsystems(request, response) {
  const subsystems = await SubsystemMaster.find()
    .sort({ name: 1 })
    .select('-normalizedName -__v')
    .populate('system', 'name isActive approvalStatus')
    .populate('approvedBy', 'userId name')
    .lean();
  return response.json({ success: true, data: { subsystems } });
}

async function findSystem(systemId) {
  if (typeof systemId !== 'string' || !mongoose.isValidObjectId(systemId)) {
    throw httpError('Select a valid parent System.', 400);
  }
  const system = await SystemMaster.findById(systemId);
  if (!system) throw httpError('Parent System not found.', 404);
  return system;
}

export async function createSubsystem(request, response) {
  const system = await findSystem(request.body.system);
  const { name, normalizedName } = normalizeName(request.body.name, 'Subsystem name');
  if (await SubsystemMaster.exists({ system: system._id, normalizedName })) {
    throw httpError('A Subsystem with that name already exists under this System.', 409);
  }
  try {
    const [subsystem] = await SubsystemMaster.create([{
      system: system._id,
      name,
      normalizedName,
      createdBy: request.user._id,
      updatedBy: request.user._id,
    }]);
    await subsystem.populate('system', 'name isActive approvalStatus');
    return response.status(201).json({ success: true, data: { subsystem: withoutNormalizedName(subsystem) } });
  } catch (error) {
    if (error.code === 11000) throw httpError('A Subsystem with that name already exists under this System.', 409);
    throw error;
  }
}

export async function updateSubsystem(request, response) {
  const subsystem = await SubsystemMaster.findById(request.params.id);
  if (!subsystem) throw httpError('Subsystem not found.', 404);
  validateActiveFlag(request.body.isActive);
  let changed = false;
  if (request.body.name !== undefined) {
    const normalized = normalizeName(request.body.name, 'Subsystem name');
    if (normalized.normalizedName !== subsystem.normalizedName) {
      subsystem.name = normalized.name;
      subsystem.normalizedName = normalized.normalizedName;
      changed = true;
    }
  }
  if (request.body.system !== undefined && String(subsystem.system) !== request.body.system) {
    const system = await findSystem(request.body.system);
    subsystem.system = system._id;
    changed = true;
  }
  if (request.body.isActive !== undefined) subsystem.isActive = request.body.isActive;
  if (changed) {
    subsystem.approvalStatus = 'pending';
    subsystem.approvedBy = undefined;
    subsystem.approvedAt = undefined;
  }
  subsystem.updatedBy = request.user._id;
  try {
    await subsystem.save();
    await subsystem.populate('system', 'name isActive approvalStatus');
    return response.json({ success: true, data: { subsystem: withoutNormalizedName(subsystem) } });
  } catch (error) {
    if (error.code === 11000) throw httpError('A Subsystem with that name already exists under this System.', 409);
    throw error;
  }
}

export async function approveSubsystem(request, response) {
  const subsystem = await SubsystemMaster.findById(request.params.id).populate('system');
  if (!subsystem) throw httpError('Subsystem not found.', 404);
  if (!subsystem.isActive || !subsystem.system?.isActive || subsystem.system.approvalStatus !== 'approved') {
    throw httpError('Approve and activate the parent System before approving this Subsystem.', 409);
  }
  subsystem.approvalStatus = 'approved';
  subsystem.approvedBy = request.user._id;
  subsystem.approvedAt = new Date();
  subsystem.updatedBy = request.user._id;
  await subsystem.save();
  await subsystem.populate('system', 'name isActive approvalStatus');
  return response.json({ success: true, data: { subsystem: withoutNormalizedName(subsystem) } });
}

export async function listHealthConditions(request, response) {
  const conditions = await HealthCondition.find()
    .sort({ name: 1 })
    .select('-normalizedName -__v')
    .populate('approvedBy', 'userId name')
    .lean();
  return response.json({ success: true, data: { conditions } });
}

export async function createHealthCondition(request, response) {
  const { name, normalizedName } = normalizeName(request.body.name, 'Health Condition');
  if (await HealthCondition.exists({ normalizedName })) throw httpError('A Health Condition with that name already exists.', 409);
  try {
    const [condition] = await HealthCondition.create([{
      name,
      normalizedName,
      createdBy: request.user._id,
      updatedBy: request.user._id,
    }]);
    return response.status(201).json({ success: true, data: { condition: withoutNormalizedName(condition) } });
  } catch (error) {
    return duplicateResponse(error, 'Health Condition');
  }
}

export async function updateHealthCondition(request, response) {
  const condition = await HealthCondition.findById(request.params.id);
  if (!condition) throw httpError('Health Condition not found.', 404);
  validateActiveFlag(request.body.isActive);
  let nameChanged = false;
  if (request.body.name !== undefined) {
    const normalized = normalizeName(request.body.name, 'Health Condition');
    if (normalized.normalizedName !== condition.normalizedName) {
      if (await HealthCondition.exists({ _id: { $ne: condition._id }, normalizedName: normalized.normalizedName })) {
        throw httpError('A Health Condition with that name already exists.', 409);
      }
      condition.name = normalized.name;
      condition.normalizedName = normalized.normalizedName;
      nameChanged = true;
    }
  }
  if (request.body.isActive !== undefined) condition.isActive = request.body.isActive;
  if (nameChanged) {
    condition.approvalStatus = 'pending';
    condition.approvedBy = undefined;
    condition.approvedAt = undefined;
  }
  condition.updatedBy = request.user._id;
  try {
    await condition.save();
    return response.json({ success: true, data: { condition: withoutNormalizedName(condition) } });
  } catch (error) {
    return duplicateResponse(error, 'Health Condition');
  }
}

export async function approveHealthCondition(request, response) {
  const condition = await HealthCondition.findById(request.params.id);
  if (!condition) throw httpError('Health Condition not found.', 404);
  if (!condition.isActive) throw httpError('An inactive Health Condition cannot be approved.', 409);
  condition.approvalStatus = 'approved';
  condition.approvedBy = request.user._id;
  condition.approvedAt = new Date();
  condition.updatedBy = request.user._id;
  await condition.save();
  return response.json({ success: true, data: { condition: withoutNormalizedName(condition) } });
}
