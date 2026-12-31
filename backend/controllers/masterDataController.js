import mongoose from 'mongoose';
import Vendor from '../models/Vendor.js';
import Currency from '../models/Currency.js';
import HealthCondition from '../models/HealthCondition.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import InventoryItem from '../models/InventoryItem.js';
import ItemIssueRequest from '../models/ItemIssueRequest.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import SystemMaster from '../models/SystemMaster.js';
import StorageLocation from '../models/StorageLocation.js';
import { normalizeMasterDisplay, normalizeMasterValue } from '../utils/normalizeMasterValue.js';
import { createCurrencyImportTemplate, normalizeCurrencyInput, parseCurrencyUpload } from '../services/currencyImportService.js';
import { runMongoTransaction } from '../utils/runMongoTransaction.js';
import { createVendorImportTemplate, parseVendorWorkbook } from '../services/vendorImportService.js';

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

function optionalMasterText(value, label, max = 120) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw httpError(`${label} must be text.`, 400);
  const normalized = value.trim();
  if (normalized.length > max) throw httpError(`${label} cannot exceed ${max} characters.`, 400);
  return normalized;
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
  const requestedCode = optionalMasterText(request.body.systemCode, 'System / Facility code', 40);
  const systemCode = requestedCode || undefined;
  if (systemCode && await SystemMaster.exists({ systemCode })) throw httpError('A System / Facility with that code already exists.', 409);
  try {
    const requestedRegTime = request.body.regTime ? new Date(request.body.regTime) : new Date();
    if (Number.isNaN(requestedRegTime.getTime())) throw httpError('Registration time must be a valid date.', 400);
    const [system] = await SystemMaster.create([{
      name,
      description: optionalMasterText(request.body.description, 'Description', 240) || name,
      systemCode: systemCode?.toUpperCase(),
      systemCategory: optionalMasterText(request.body.systemCategory, 'System / facility category', 120) || '',
      userId: optionalMasterText(request.body.userId, 'User ID', 80) || request.user.userId,
      stageId: optionalMasterText(request.body.stageId, 'Stage ID', 80) || '',
      regStatus: optionalMasterText(request.body.regStatus, 'Registration status', 80) || '',
      regTime: requestedRegTime,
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
  if (request.body.systemCode !== undefined) {
    const systemCode = (optionalMasterText(request.body.systemCode, 'System / Facility code', 40) || '').toUpperCase();
    if (systemCode && await SystemMaster.exists({ _id: { $ne: system._id }, systemCode })) throw httpError('A System / Facility with that code already exists.', 409);
    if (system.systemCode && system.systemCode !== systemCode && await StorageLocation.exists({ systemCode: system.systemCode })) {
      throw httpError('This System code is used by Location / Tag records. Update those records before changing the code.', 409);
    }
    system.systemCode = systemCode || undefined;
  }
  for (const key of ['description', 'systemCategory', 'stageId', 'userId', 'regStatus']) {
    if (request.body[key] !== undefined) system[key] = optionalMasterText(request.body[key], key, key === 'description' ? 240 : 120);
  }
  if (request.body.regTime !== undefined) {
    const regTime = request.body.regTime ? new Date(request.body.regTime) : undefined;
    if (regTime && Number.isNaN(regTime.getTime())) throw httpError('Registration time must be a valid date.', 400);
    system.regTime = regTime;
  }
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

export async function deleteSubsystem(request, response) {
  const subsystem = await SubsystemMaster.findById(request.params.id).populate('system', 'name');
  if (!subsystem) throw httpError('Subsystem not found.', 404);
  const inUse = await InventoryItem.exists({ system: subsystem.system?.name, subsystem: subsystem.name })
    || await ItemIssueRequest.exists({ system: subsystem.system?.name, subsystem: subsystem.name });
  if (inUse) throw httpError('This Subsystem is referenced by inventory or item requests and cannot be deleted.', 409);
  await SubsystemMaster.deleteOne({ _id: subsystem._id });
  return response.json({ success: true, data: { deletedId: subsystem._id } });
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

function withoutNormalizedCountryName(record) {
  if (!record) return record;
  const value = typeof record.toObject === 'function' ? record.toObject() : { ...record };
  delete value.normalizedCountryName;
  return value;
}

function currencyDuplicateError(error) {
  if (error.code === 11000) {
    throw httpError('This Country and Currency Code combination already exists.', 409);
  }
  throw error;
}

export async function listCurrencies(request, response) {
  const { search = '', approvalStatus = '', isActive = '', page = '1', limit = '20' } = request.query;
  if (typeof search !== 'string' || search.length > 120) {
    throw httpError('Search text must be 120 characters or fewer.', 400);
  }
  if (typeof approvalStatus !== 'string'
    || (approvalStatus && !['pending', 'approved', 'rejected'].includes(approvalStatus))) {
    throw httpError('Approval status filter is invalid.', 400);
  }
  if (typeof isActive !== 'string' || (isActive && !['true', 'false'].includes(isActive))) {
    throw httpError('Active status filter must be true or false.', 400);
  }
  const pageNumber = Number(page);
  const pageSize = Number(limit);
  if (!Number.isInteger(pageNumber) || pageNumber < 1
    || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw httpError('Page must be positive and limit must be between 1 and 100.', 400);
  }

  const filters = [];
  if (approvalStatus === 'pending') {
    filters.push({ $or: [{ approvalStatus: 'pending' }, { approvalStatus: { $exists: false } }] });
  } else if (approvalStatus) {
    filters.push({ approvalStatus });
  }
  if (isActive) filters.push({ isActive: isActive === 'true' });
  if (search.trim()) {
    const expression = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filters.push({ $or: [
      { countryName: expression },
      { code: expression },
      { name: expression },
      { symbol: expression },
    ] });
  }
  const query = filters.length ? { $and: filters } : {};
  const [records, total] = await Promise.all([
    Currency.find(query)
      .sort({ countryName: 1, code: 1 })
      .skip((pageNumber - 1) * pageSize)
      .limit(pageSize)
      .select('-normalizedCountryName -__v')
      .populate('approvedBy', 'userId name')
      .lean(),
    Currency.countDocuments(query),
  ]);
  return response.json({
    success: true,
    data: {
      currencies: records,
      total,
      page: pageNumber,
      limit: pageSize,
      totalPages: Math.ceil(total / pageSize),
    },
  });
}

export async function createCurrency(request, response) {
  const currencyData = normalizeCurrencyInput(request.body);
  if (await Currency.exists({
    normalizedCountryName: currencyData.normalizedCountryName,
    code: currencyData.code,
  })) {
    throw httpError('This Country and Currency Code combination already exists.', 409);
  }
  try {
    const [currency] = await Currency.create([{
      ...currencyData,
      isActive: true,
      approvalStatus: 'pending',
      createdBy: request.user._id,
      updatedBy: request.user._id,
    }]);
    return response.status(201).json({ success: true, data: { currency: withoutNormalizedCountryName(currency) } });
  } catch (error) {
    return currencyDuplicateError(error);
  }
}

export async function updateCurrency(request, response) {
  const currency = await Currency.findById(request.params.id);
  if (!currency) throw httpError('Currency record not found.', 404);
  validateActiveFlag(request.body.isActive);

  const identityFields = ['countryName', 'code', 'name', 'symbol'];
  const identityProvided = identityFields.some((field) => request.body[field] !== undefined);
  if (identityProvided) {
    const normalized = normalizeCurrencyInput({ ...currency.toObject(), ...request.body });
    const countryChanged = normalized.normalizedCountryName !== currency.normalizedCountryName;
    const codeChanged = normalized.code !== currency.code;
    const detailsChanged = countryChanged || codeChanged
      || normalized.name !== currency.name
      || normalized.symbol !== currency.symbol;
    if (detailsChanged) {
      if (codeChanged && await PurchaseOrder.exists({ currency: currency._id })) {
        throw httpError('Currency codes used by Purchase Orders cannot be changed. Add a new Country and Currency combination instead.', 409);
      }
      if (countryChanged || codeChanged) {
        const duplicate = await Currency.exists({
          _id: { $ne: currency._id },
          normalizedCountryName: normalized.normalizedCountryName,
          code: normalized.code,
        });
        if (duplicate) throw httpError('This Country and Currency Code combination already exists.', 409);
      }
      Object.assign(currency, normalized);
      currency.approvalStatus = 'pending';
      currency.approvedBy = undefined;
      currency.approvedAt = undefined;
    }
  }
  if (request.body.isActive !== undefined) currency.isActive = request.body.isActive;
  currency.updatedBy = request.user._id;
  try {
    await currency.save();
    return response.json({ success: true, data: { currency: withoutNormalizedCountryName(currency) } });
  } catch (error) {
    return currencyDuplicateError(error);
  }
}

export async function approveCurrency(request, response) {
  const currency = await Currency.findById(request.params.id);
  if (!currency) throw httpError('Currency record not found.', 404);
  if (!currency.isActive) throw httpError('An inactive currency cannot be approved.', 409);
  const normalized = normalizeCurrencyInput(currency.toObject());
  Object.assign(currency, normalized);
  currency.approvalStatus = 'approved';
  currency.approvedBy = request.user._id;
  currency.approvedAt = new Date();
  currency.updatedBy = request.user._id;
  await currency.save();
  return response.json({ success: true, data: { currency: withoutNormalizedCountryName(currency) } });
}

export async function deleteCurrency(request, response) {
  if (await PurchaseOrder.exists({ currency: request.params.id })) {
    throw httpError('This currency is referenced by a Purchase Order and cannot be deleted. Deactivate it instead.', 409);
  }
  const currency = await Currency.findByIdAndDelete(request.params.id).select('_id countryName code');
  if (!currency) throw httpError('Currency record not found.', 404);
  return response.json({ success: true, message: `${currency.countryName || currency.code} currency record deleted.` });
}

export async function downloadCurrencyImportTemplate(request, response) {
  const buffer = await createCurrencyImportTemplate();
  response.set({
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="country-currency-template.xlsx"',
  });
  return response.send(buffer);
}

export async function previewCurrencyImport(request, response) {
  if (!request.file) throw httpError('Select a Country and Currency CSV file.', 400);
  const rows = await parseCurrencyUpload(request.file);
  const previewRows = [];
  const seenKeys = new Set();
  const candidates = [];
  for (const { rowNumber, record } of rows) {
    const preview = { rowNumber, record, errors: [], exists: false };
    try {
      const normalized = normalizeCurrencyInput(record);
      preview.record = {
        countryName: normalized.countryName,
        code: normalized.code,
        name: normalized.name,
        symbol: normalized.symbol,
      };
      const key = `${normalized.normalizedCountryName}:${normalized.code}`;
      if (seenKeys.has(key)) preview.errors.push('This Country and Currency Code combination appears more than once in the file.');
      else {
        seenKeys.add(key);
        candidates.push({ rowNumber, key, normalized });
      }
    } catch (error) {
      preview.errors.push(error.message);
    }
    previewRows.push(preview);
  }
  if (!candidates.length) {
    return response.json({ success: true, data: { records: previewRows } });
  }
  const existing = await Currency.find({
    $or: candidates.map(({ normalized }) => ({
      normalizedCountryName: normalized.normalizedCountryName,
      code: normalized.code,
    })),
  }).select('normalizedCountryName code').lean();
  const existingKeys = new Set(existing.map(({ normalizedCountryName, code }) => `${normalizedCountryName}:${code}`));
  for (const { rowNumber, key } of candidates) {
    const row = previewRows.find((entry) => entry.rowNumber === rowNumber);
    if (existingKeys.has(key)) {
      row.exists = true;
      row.errors.push('This combination already exists and will be skipped during import.');
    }
  }
  return response.json({ success: true, data: { records: previewRows } });
}

export async function importCurrencies(request, response) {
  if (!request.file) throw httpError('Select a Country and Currency CSV file.', 400);
  const rows = await parseCurrencyUpload(request.file);
  const errors = [];
  const normalizedRows = [];
  const seenKeys = new Set();
  for (const { rowNumber, record } of rows) {
    try {
      const normalized = normalizeCurrencyInput(record);
      const key = `${normalized.normalizedCountryName}:${normalized.code}`;
      if (seenKeys.has(key)) {
        errors.push({ rowNumber, message: 'This Country and Currency Code combination appears more than once in the file.' });
      } else {
        seenKeys.add(key);
        normalizedRows.push({ rowNumber, ...normalized });
      }
    } catch (error) {
      errors.push({ rowNumber, message: error.message });
    }
  }
  if (errors.length) {
    return response.status(422).json({
      success: false,
      message: 'No currencies were imported. Correct the CSV errors and retry.',
      data: { errors },
    });
  }
  if (!normalizedRows.length) throw httpError('The Currency CSV contains no data rows.', 400);

  const existing = await Currency.find({
    $or: normalizedRows.map(({ normalizedCountryName, code }) => ({ normalizedCountryName, code })),
  }).select('normalizedCountryName code').lean();
  const existingKeys = new Set(existing.map(({ normalizedCountryName, code }) => `${normalizedCountryName}:${code}`));
  const pendingRows = normalizedRows.filter(({ normalizedCountryName, code }) => (
    !existingKeys.has(`${normalizedCountryName}:${code}`)
  ));
  if (pendingRows.length) {
    try {
      await runMongoTransaction(async (session) => {
        await Currency.insertMany(pendingRows.map(({ rowNumber, ...currencyData }) => ({
          ...currencyData,
          isActive: true,
          approvalStatus: 'pending',
          createdBy: request.user._id,
          updatedBy: request.user._id,
        })), { session, ordered: true });
      });
    } catch (error) {
      return currencyDuplicateError(error);
    }
  }
  return response.status(201).json({
    success: true,
    message: `${pendingRows.length} currency record(s) imported as pending approval.`,
    data: {
      imported: pendingRows.length,
      skippedExisting: normalizedRows.length - pendingRows.length,
      approvalStatus: 'pending',
    },
  });
}

async function readVendorWorkbook(buffer) {
  const rows = await parseVendorWorkbook(buffer);
  const found = await Vendor.find({ vendorCode: { $in: rows.map(({ vendorCode }) => vendorCode).filter(Boolean) } }).select('vendorCode').lean();
  const existing = new Set(found.map(({ vendorCode }) => vendorCode));
  rows.forEach((row) => { if (existing.has(row.vendorCode)) row.errors.push('Vendor Code already exists.'); });
  return rows;
}

export async function downloadVendorImportTemplate(request, response) {
  const buffer = await createVendorImportTemplate();
  response.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="vendor-template.xlsx"' });
  return response.send(buffer);
}

export async function previewVendorImport(request, response) {
  if (!request.file) throw httpError('Select a Vendor .xlsx workbook.', 400);
  const rows = await readVendorWorkbook(request.file.buffer);
  return response.json({ success: true, data: { rows } });
}

export async function importVendors(request, response) {
  if (!request.file) throw httpError('Select a Vendor .xlsx workbook.', 400);
  const rows = await readVendorWorkbook(request.file.buffer);
  const errors = rows.flatMap(({ rowNumber, errors: rowErrors }) => rowErrors.map((message) => ({ rowNumber, message })));
  if (!rows.length) throw httpError('Vendor workbook contains no records.', 400);
  if (errors.length) return response.status(422).json({ success: false, message: 'No vendors were imported. Correct the workbook errors.', data: { errors } });
  await runMongoTransaction((session) => Vendor.insertMany(rows.map(({ vendorCode, vendorName }) => ({
    vendorCode,
    vendorName,
    isActive: false,
    approvalStatus: 'pending',
    createdBy: request.user._id,
    updatedBy: request.user._id,
  })), { session, ordered: true }));
  return response.status(201).json({ success: true, message: `${rows.length} vendor(s) imported as pending approval and inactive.`, data: { imported: rows.length } });
}

export async function listVendors(request, response) {
  const vendors = await Vendor.find().sort({ vendorCode: 1 }).select('vendorCode vendorName isActive approvalStatus approvedBy approvedAt createdAt')
    .populate('approvedBy', 'userId name').lean();
  return response.json({ success: true, data: { vendors } });
}

export async function approveVendor(request, response) {
  const vendor = await Vendor.findById(request.params.id);
  if (!vendor) throw httpError('Vendor not found.', 404);
  vendor.approvalStatus = 'approved';
  vendor.approvedBy = request.user._id;
  vendor.approvedAt = new Date();
  vendor.updatedBy = request.user._id;
  await vendor.save();
  return response.json({ success: true, data: { vendor } });
}

export async function updateVendor(request, response) {
  const vendor = await Vendor.findById(request.params.id);
  if (!vendor) throw httpError('Vendor not found.', 404);
  validateActiveFlag(request.body.isActive);
  if (request.body.isActive === true && vendor.approvalStatus !== 'approved') {
    throw httpError('Approve the vendor before activating it.', 409);
  }
  if (request.body.isActive !== undefined) vendor.isActive = request.body.isActive;
  vendor.updatedBy = request.user._id;
  await vendor.save();
  return response.json({ success: true, data: { vendor } });
}
