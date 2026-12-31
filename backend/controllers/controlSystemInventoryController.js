import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import InventoryImport from '../models/InventoryImport.js';
import InventoryItem from '../models/InventoryItem.js';
import User from '../models/User.js';
import HealthCondition from '../models/HealthCondition.js';
import { ROLES } from '../config/roles.js';
import { normalizeMasterValue } from '../utils/normalizeMasterValue.js';
import { runMongoTransaction } from '../utils/runMongoTransaction.js';
import { clearHealthConditionBadNotification, notifyHealthConditionBad } from '../services/notificationService.js';
import { getPostedReceiptDatesByPoReference, getShelfLifeEndDate } from '../services/shelfLifeService.js';
import {
  createInventoryTemplate,
  fingerprintInventoryRecord,
  getControlSystemReferenceData,
  getAssignedSystemNames,
  getInventoryTemplateOptions,
  parseInventoryWorkbook,
} from '../services/controlSystemInventoryService.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function uploadedFilename(filename) {
  const safeName = String(filename || '')
    .replace(/[\\/]/g, '/')
    .split('/')
    .pop()
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 255);
  return safeName || 'inventory.xlsx';
}

function withValidationSummary(parsed, duplicateImport = null) {
  const invalidRowNumbers = new Set(parsed.errors.map(({ rowNumber }) => rowNumber));
  for (const warning of parsed.globalWarnings) {
    for (const rowNumber of warning.rows) invalidRowNumbers.add(rowNumber);
  }
  return {
    variant: parsed.variant,
    headers: parsed.headers,
    totalRows: parsed.totalRows,
    validRows: parsed.totalRows - invalidRowNumbers.size,
    invalidRows: invalidRowNumbers.size,
    errors: parsed.errors,
    globalWarnings: parsed.globalWarnings,
    rows: parsed.previewRows,
    duplicateImport,
    canImport: parsed.errors.length === 0 && parsed.globalWarnings.length === 0 && !duplicateImport,
  };
}

function assignmentValue(value) {
  if (typeof value === 'string') return normalizeMasterValue(value);
  if (!value || typeof value !== 'object') return '';
  return normalizeMasterValue(value.name || value._id?.toString?.() || value._id || value.id || '');
}

async function persistEngineerAssignments(parsedRows, session) {
  const assignmentsByEngineer = new Map();
  for (const { assignment } of parsedRows) {
    if (!assignment) continue;
    const engineerId = String(assignment.engineerId);
    const existing = assignmentsByEngineer.get(engineerId) || {
      engineerId: assignment.engineerId,
      userId: assignment.userId,
      systems: new Map(),
      subsystems: new Map(),
    };
    existing.systems.set(normalizeMasterValue(assignment.systemName), {
      id: String(assignment.systemId),
      name: assignment.systemName,
    });
    if (assignment.subsystemName) existing.subsystems.set(normalizeMasterValue(assignment.subsystemName), assignment.subsystemName);
    assignmentsByEngineer.set(engineerId, existing);
  }
  if (!assignmentsByEngineer.size) return 0;

  const assignments = [...assignmentsByEngineer.values()];
  const engineers = await User.find({
    _id: { $in: assignments.map(({ engineerId }) => engineerId) },
    role: ROLES.ENGINEER,
    isActive: true,
  }).select('_id userId assignedSystems assignedSubSystems').session(session).lean();
  const engineerById = new Map(engineers.map((engineer) => [String(engineer._id), engineer]));
  if (engineerById.size !== assignments.length) {
    throw httpError('An Engineer in the workbook no longer exists or is inactive. No inventory or assignment changes were committed.', 409);
  }

  const operations = [];
  let assignmentCount = 0;
  for (const assignment of assignments) {
    const engineer = engineerById.get(String(assignment.engineerId));
    const existingSystems = new Set((engineer.assignedSystems || []).map(assignmentValue));
    const existingSubsystems = new Set((engineer.assignedSubSystems || []).map(assignmentValue));
    const addSystems = [...assignment.systems.values()]
      .filter(({ id, name }) => !existingSystems.has(normalizeMasterValue(name)) && !existingSystems.has(normalizeMasterValue(id)))
      .map(({ name }) => name);
    const addSubsystems = [...assignment.subsystems.entries()]
      .filter(([key]) => !existingSubsystems.has(key))
      .map(([, name]) => name);
    const addToSet = {};
    if (addSystems.length) addToSet.assignedSystems = { $each: addSystems };
    if (addSubsystems.length) addToSet.assignedSubSystems = { $each: addSubsystems };
    assignmentCount += addSystems.length + addSubsystems.length;
    if (Object.keys(addToSet).length) {
      operations.push({
        updateOne: {
          filter: { _id: engineer._id, role: ROLES.ENGINEER, isActive: true },
          update: { $addToSet: addToSet },
        },
      });
    }
  }
  if (!operations.length) return 0;
  const result = await User.bulkWrite(operations, { session, ordered: true });
  if (result.matchedCount !== operations.length) {
    throw httpError('Engineer assignments changed during import. No inventory or assignment changes were committed.', 409);
  }
  return assignmentCount;
}

async function addExistingRecordErrors(parsed) {
  const fingerprints = [...new Set(parsed.rows.map(({ fingerprint }) => fingerprint))];
  const systems = [...new Set(parsed.rows.map(({ record }) => record.system))];
  const itemNames = [...new Set(parsed.rows.map(({ record }) => record.itemName))];
  const candidateFingerprints = new Set(fingerprints);
  const existingRecords = await InventoryItem.find({
    section: 'Control System',
    system: { $in: systems },
    itemName: { $in: itemNames },
  })
    .select('sNo system subsystem itemName interlockPart serviceClassification tagNumber location modelNumber srNo manufacturer yearOfMfg yearOfInstallation serviceShelfLife healthCondition custodian custodianUser custodianUserId custodianName poRef description firmwareVersion qty spares installedQty spareQty minimumSpareQty healthConditionStatus remarks serialNumber sectionVariant')
    .lean();
  const existingFingerprints = new Set();
  const errorsByRowNumber = new Map(parsed.errors.map((rowError) => [rowError.rowNumber, rowError]));
  for (const record of existingRecords) {
    const variant = record.sectionVariant === 'sectionIII' ? 'sectionIII' : 'standard';
    const fingerprint = fingerprintInventoryRecord(record, variant);
    if (candidateFingerprints.has(fingerprint)) existingFingerprints.add(fingerprint);
  }
  for (const row of parsed.rows) {
    if (!existingFingerprints.has(row.fingerprint)) continue;
    const message = 'An identical inventory record already exists in MongoDB.';
    row.previewRow.errors.push(message);
    const rowErrors = errorsByRowNumber.get(row.previewRow.rowNumber);
    if (rowErrors) rowErrors.messages.push(message);
    else {
      const newRowErrors = { rowNumber: row.previewRow.rowNumber, messages: [message] };
      parsed.errors.push(newRowErrors);
      errorsByRowNumber.set(newRowErrors.rowNumber, newRowErrors);
    }
  }
}

const COMMITTED_IMPORT_STATUSES = ['completed', 'imported', 'pending_approval'];
const RETRYABLE_IMPORT_STATUSES = ['validation_failed', 'failed'];

function importAttempt(request, parsed, status, errors, globalWarnings, successfulRows, attemptNumber) {
  const limitedErrors = errors.slice(0, 500);
  return {
    attemptNumber,
    attemptedAt: new Date(),
    uploadedBy: request.user._id,
    uploaderUserId: request.user.userId,
    uploaderName: request.user.name,
    uploaderRole: request.user.role,
    totalRows: parsed.totalRows,
    successfulRows,
    failedRows: parsed.totalRows - successfulRows,
    errorCount: errors.reduce((count, row) => count + row.messages.length, 0) + globalWarnings.length,
    status,
    rowErrors: limitedErrors,
    errorsTruncated: errors.length > limitedErrors.length,
    globalWarnings,
  };
}

function latestAttemptFields(request, parsed, filename, attempt) {
  return {
    originalFilename: filename,
    variant: parsed.variant,
    uploadedBy: request.user._id,
    uploaderUserId: request.user.userId,
    uploaderName: request.user.name,
    uploaderRole: request.user.role,
    totalRows: attempt.totalRows,
    successfulRows: attempt.successfulRows,
    failedRows: attempt.failedRows,
    errorCount: attempt.errorCount,
    status: attempt.status,
    rowErrors: attempt.rowErrors,
    errorsTruncated: attempt.errorsTruncated,
    globalWarnings: attempt.globalWarnings,
  };
}

async function persistImportAttempt({ request, parsed, filename, status, errors, globalWarnings = [], successfulRows = 0, session }) {
  for (let retry = 0; retry < 5; retry += 1) {
    let existingQuery = InventoryImport.findOne({ fileHash: parsed.fileHash });
    if (session) existingQuery = existingQuery.session(session);
    const existing = await existingQuery;
    if (existing && COMMITTED_IMPORT_STATUSES.includes(existing.status)) {
      throw httpError(`This workbook was already imported as ${existing.importId}.`, 409);
    }

    const attemptNumber = (existing?.attempts?.length || 0) + 1;
    const attempt = importAttempt(request, parsed, status, errors, globalWarnings, successfulRows, attemptNumber);
    const latestFields = latestAttemptFields(request, parsed, filename, attempt);
    if (!existing) {
      const newHistory = {
        _id: new mongoose.Types.ObjectId(),
        importId: `CSI-${new mongoose.Types.ObjectId().toString()}`,
        fileHash: parsed.fileHash,
        ...latestFields,
        attempts: [attempt],
      };
      try {
        const [created] = session
          ? await InventoryImport.create([newHistory], { session })
          : await InventoryImport.create([newHistory]);
        return created;
      } catch (error) {
        if (error.code !== 11000) throw error;
        continue;
      }
    }

    const versionFilter = existing.__v === undefined ? { __v: { $exists: false } } : { __v: existing.__v };
    const updated = await InventoryImport.findOneAndUpdate({
      _id: existing._id,
      ...versionFilter,
      status: { $in: RETRYABLE_IMPORT_STATUSES },
    }, {
      $set: latestFields,
      $push: { attempts: attempt },
      $inc: { __v: 1 },
    }, { new: true, runValidators: true, ...(session ? { session } : {}) });
    if (updated) return updated;
  }
  throw httpError('Import history changed concurrently. Retry the upload.', 409);
}

function publicImport(importRecord) {
  const result = importRecord.toObject ? importRecord.toObject() : { ...importRecord };
  delete result.fileHash;
  result.errors = result.rowErrors || result.errors || [];
  delete result.rowErrors;
  return result;
}

export async function downloadTemplate(request, response) {
  const variant = request.query.variant || 'standard';
  let customHeaders = request.query.customHeaders || [];
  let excludedHeaders = request.query.excludedHeaders || [];
  if (typeof customHeaders === 'string') {
    try { customHeaders = JSON.parse(customHeaders); }
    catch { throw httpError('Additional column headings must be submitted as a valid JSON array.', 400); }
  }
  if (typeof excludedHeaders === 'string') {
    try { excludedHeaders = JSON.parse(excludedHeaders); }
    catch { throw httpError('Removed standard headings must be submitted as a valid JSON array.', 400); }
  }
  if (Array.isArray(customHeaders) && customHeaders.length && request.user.role !== ROLES.ADMINISTRATIVE) {
    throw httpError('Only an Administrative user can add custom inventory template headings.', 403);
  }
  const buffer = await createInventoryTemplate(variant, customHeaders, excludedHeaders);
  response.set({
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="control-systems-inventory-${variant}.xlsx"`,
    'Content-Length': buffer.length,
  });
  return response.send(buffer);
}

export async function getReferenceOptions(request, response) {
  const references = await getControlSystemReferenceData();
  const isAssignmentScoped = [ROLES.ENGINEER, ROLES.APPROVER].includes(request.user.role);
  const assignedSystems = new Set((request.user.assignedSystems || []).map(normalizeMasterValue));
  const assignedSubSystems = new Set((request.user.assignedSubSystems || []).map(normalizeMasterValue));
  const systems = references.systems
    .filter((system) => !isAssignmentScoped || assignedSystems.has(normalizeMasterValue(system.name)))
    .map(({ name }) => name)
    .sort();
  const subsystemEntries = [];
  for (const [systemId, subsystemMap] of references.subsystemsBySystemId) {
    const system = references.systemsById.get(systemId);
    if (!system || !systems.includes(system.name)) continue;
    const values = [...subsystemMap.values()]
      .filter((subsystem) => !isAssignmentScoped || !assignedSubSystems.size || assignedSubSystems.has(normalizeMasterValue(subsystem.name)))
      .map(({ name }) => name)
      .sort();
    subsystemEntries.push([system.name, values]);
  }
  const subsystems = Object.fromEntries(subsystemEntries);
  const locations = [];
  for (const [systemName, locationMap] of references.locationsBySystem) {
    if (isAssignmentScoped && !assignedSystems.has(systemName)) continue;
    locations.push(...locationMap.values());
  }
  return response.json({
    success: true,
    data: {
      systems,
      subsystems,
      locations: [...new Set(locations)],
      conditions: [...new Set([...references.healthConditions.map(({ name }) => name), 'Bad'])].sort(),
      engineers: [ROLES.ADMINISTRATIVE, ROLES.SUPERVISOR].includes(request.user.role)
        ? references.engineers
          .filter(({ isActive }) => isActive)
          .map((engineer) => ({
            userId: engineer.userId,
            name: engineer.name,
            assignedSystems: getAssignedSystemNames(engineer, references),
            assignedSubSystems: engineer.assignedSubSystems || [],
          }))
        : [],
      templates: getInventoryTemplateOptions(),
    },
  });
}

async function parseRequestFile(request) {
  if (!request.file) throw httpError('Select an .xlsx file to upload.', 400);
  const references = await getControlSystemReferenceData();
  const defaultCustodianUserId = request.body?.defaultCustodianUserId;
  if (defaultCustodianUserId !== undefined
    && (typeof defaultCustodianUserId !== 'string' || defaultCustodianUserId.trim().length > 80)) {
    throw httpError('Default Custodian must be a User ID no longer than 80 characters.', 400);
  }
  let custodianOverrides = request.body?.custodianOverrides;
  if (custodianOverrides === undefined || custodianOverrides === '') custodianOverrides = {};
  if (typeof custodianOverrides === 'string') {
    try {
      custodianOverrides = JSON.parse(custodianOverrides || '{}');
    } catch {
      throw httpError('Custodian row assignments must be valid JSON.', 400);
    }
  }
  if (!custodianOverrides || typeof custodianOverrides !== 'object' || Array.isArray(custodianOverrides)) {
    throw httpError('Custodian row assignments must be an object keyed by Excel row number.', 400);
  }
  const overrideEntries = Object.entries(custodianOverrides);
  if (overrideEntries.length > 5000 || overrideEntries.some(([rowNumber, userId]) => (
    !/^[1-9]\d*$/.test(rowNumber)
    || Number(rowNumber) < 2
    || Number(rowNumber) > 5001
    || typeof userId !== 'string'
    || userId.trim().length > 80
  ))) {
    throw httpError('Custodian row assignments contain an invalid Excel row number or User ID.', 400);
  }
  custodianOverrides = Object.fromEntries(overrideEntries.map(([rowNumber, userId]) => [rowNumber, userId.trim()]));
  const parsed = await parseInventoryWorkbook(request.file.buffer, references, {
    defaultCustodianUserId: defaultCustodianUserId?.trim() || '',
    custodianOverrides,
  });
  await addExistingRecordErrors(parsed);
  return parsed;
}

export async function previewImport(request, response) {
  if (!request.file) throw httpError('Select an .xlsx file to upload.', 400);
  const fileHash = createHash('sha256').update(request.file.buffer).digest('hex');
  const duplicateImport = await InventoryImport.findOne({ fileHash, status: { $in: COMMITTED_IMPORT_STATUSES } })
    .select('importId status createdAt')
    .lean();
  const parsed = await parseRequestFile(request);
  return response.json({
    success: true,
    data: {
      preview: withValidationSummary(parsed, duplicateImport),
    },
  });
}

export async function confirmImport(request, response) {
  if (!request.file) throw httpError('Select an .xlsx file to upload.', 400);
  const filename = uploadedFilename(request.file.originalname);
  const fileHash = createHash('sha256').update(request.file.buffer).digest('hex');
  const duplicateImport = await InventoryImport.findOne({ fileHash, status: { $in: COMMITTED_IMPORT_STATUSES } })
    .select('importId status createdAt')
    .lean();
  if (duplicateImport) {
    return response.status(409).json({
      success: false,
      message: `This workbook was already imported as ${duplicateImport.importId}.`,
      data: { duplicateImport },
    });
  }

  const parsed = await parseRequestFile(request);
  if (parsed.errors.length || parsed.globalWarnings.length) {
    const savedHistory = await persistImportAttempt({
      request,
      parsed,
      filename,
      status: 'validation_failed',
      errors: parsed.errors,
      globalWarnings: parsed.globalWarnings,
    });
    return response.status(422).json({
      success: false,
      message: 'Import was not performed because the workbook contains validation errors.',
      data: {
        import: publicImport(savedHistory),
        preview: withValidationSummary(parsed),
      },
    });
  }

  try {
    const { savedHistory, assignmentsUpdated } = await runMongoTransaction(async (session) => {
      const importRecord = await persistImportAttempt({
        request,
        parsed,
        filename,
        status: 'imported',
        errors: [],
        globalWarnings: [],
        successfulRows: parsed.totalRows,
        session,
      });
      const records = parsed.rows.map(({ record }) => ({
        ...record,
        section: 'Control System',
        importId: importRecord._id,
        importedBy: request.user._id,
      }));
      const assignmentsUpdated = await persistEngineerAssignments(parsed.rows, session);
      await InventoryItem.insertMany(records, { session, ordered: true });
      return { savedHistory: importRecord, assignmentsUpdated };
    });
    return response.status(201).json({
      success: true,
      message: `${parsed.totalRows} inventory record(s) imported; ${assignmentsUpdated} Engineer assignment(s) updated.`,
      data: { import: publicImport(savedHistory), assignmentsUpdated },
    });
  } catch (error) {
    const concurrentImport = await InventoryImport.findOne({ fileHash })
      .select('importId status createdAt')
      .lean();
    if (concurrentImport) {
      throw httpError(`This workbook was already imported as ${concurrentImport.importId}.`, 409);
    }
    const failedHistory = await persistImportAttempt({
      request,
      parsed,
      filename,
      status: 'failed',
      errors: [{
        rowNumber: 1,
        messages: ['The atomic database import failed. No inventory records were committed.'],
      }],
      globalWarnings: parsed.globalWarnings,
    });
    throw Object.assign(new Error(error.status === 503
      ? error.message
      : `Inventory import ${failedHistory.importId} failed; no records were committed.`), {
      status: error.status || 500,
      cause: error,
    });
  }
}

export async function listImportHistory(request, response) {
  const imports = await InventoryImport.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .select('importId originalFilename variant uploaderUserId uploaderName uploaderRole totalRows successfulRows failedRows errorCount status globalWarnings attempts.attemptNumber attempts.attemptedAt attempts.status attempts.totalRows attempts.successfulRows attempts.failedRows attempts.errorCount attempts.globalWarnings createdAt')
    .lean();
  return response.json({ success: true, data: { imports } });
}

export async function listImportedInventory(request, response) {
  const query = { section: 'Control System', importId: { $exists: true } };
  const filters = [];
  for (const field of ['search', 'system', 'subsystem', 'location', 'condition', 'healthCondition', 'custodian']) {
    const value = request.query[field];
    if (value !== undefined && (typeof value !== 'string' || value.length > 120)) {
      throw httpError(`${field} filter must be a string no longer than 120 characters.`, 400);
    }
  }
  if (request.query.search) {
    const expression = new RegExp(request.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filters.push({
      $or: [
        { sNo: expression },
        { itemName: expression },
        { system: expression },
        { subsystem: expression },
        { interlockPart: expression },
        { serviceClassification: expression },
        { tagNumber: expression },
        { serialNumber: expression },
        { modelNumber: expression },
        { srNo: expression },
        { manufacturer: expression },
        { custodian: expression },
        { custodianUserId: expression },
        { custodianName: expression },
        { poRef: expression },
        { description: expression },
        { firmwareVersion: expression },
        { spares: expression },
        { healthConditionStatus: expression },
        { remarks: expression },
      ],
    });
  }
  if (request.query.system) filters.push({ system: request.query.system });
  if (request.query.subsystem) filters.push({ subsystem: request.query.subsystem });
  if (request.query.location) filters.push({ location: request.query.location });
  if (request.query.condition) filters.push({ healthCondition: request.query.condition });
  if (request.query.custodian) {
    const custodianExpression = new RegExp(request.query.custodian.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filters.push({ $or: [{ custodianUserId: custodianExpression }, { custodianName: custodianExpression }, { custodian: custodianExpression }] });
  }
  if (request.query.healthCondition) filters.push({ healthConditionStatus: request.query.healthCondition });

  if ([ROLES.ENGINEER, ROLES.APPROVER].includes(request.user.role)) {
    const assignedSystems = request.user.assignedSystems || [];
    if (!assignedSystems.length) query._id = { $exists: false };
    else {
      filters.push({ system: { $in: assignedSystems } });
      const assignedSubSystems = request.user.assignedSubSystems || [];
      if (assignedSubSystems.length) {
        filters.push({ subsystem: { $in: assignedSubSystems } });
      }
    }
  }
  if (filters.length) query.$and = filters;

  const page = Number(request.query.page || 1);
  const limit = Number(request.query.limit || 50);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw httpError('Page and limit must be valid positive integers; limit cannot exceed 100.', 400);
  }
  const [records, total] = await Promise.all([
    InventoryItem.find(query)
      .sort({ system: 1, subsystem: 1, itemName: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-recordFingerprint -__v')
      .lean(),
    InventoryItem.countDocuments(query),
  ]);
  const purchaseDates = await getPostedReceiptDatesByPoReference(records);
  const recordsWithDates = records.map((record) => {
    const purchaseDate = purchaseDates.get(normalizeMasterValue(record.poRef)) || null;
    return {
      ...record,
      customFields: record.customFields instanceof Map ? Object.fromEntries(record.customFields) : record.customFields || {},
      purchaseDate,
      shelfLifeEndDate: getShelfLifeEndDate({ ...record, purchaseDate }),
    };
  });
  return response.json({ success: true, data: { records: recordsWithDates, total, page, limit } });
}

export async function updateImportedInventoryHealthCondition(request, response) {
  const record = await InventoryItem.findOne({
    _id: request.params.id,
    section: 'Control System',
    importId: { $exists: true },
  });
  if (!record) throw httpError('Imported inventory record not found.', 404);

  const role = request.user.role;
  if (role === ROLES.SUPERVISOR) {
    const section = normalizeMasterValue(request.user.section || request.user.department);
    if (section !== normalizeMasterValue('Control System')) {
      throw httpError('Only Control System Supervisors can update this inventory condition.', 403);
    }
  } else if (role === ROLES.ENGINEER) {
    const references = await getControlSystemReferenceData();
    const assignedSystems = getAssignedSystemNames(request.user, references);
    if (!assignedSystems.some((system) => normalizeMasterValue(system) === normalizeMasterValue(record.system))) {
      throw httpError('You are not assigned to this inventory System.', 403);
    }
    const assignedSubSystems = request.user.assignedSubSystems || [];
    if (record.subsystem && assignedSubSystems.length
      && !assignedSubSystems.some((subsystem) => normalizeMasterValue(subsystem) === normalizeMasterValue(record.subsystem))) {
      throw httpError('You are not assigned to this inventory Subsystem.', 403);
    }
  } else if (role !== ROLES.ADMINISTRATIVE) {
    throw httpError('You do not have permission to update this inventory condition.', 403);
  }

  const submittedStatus = request.body.healthConditionStatus.trim();
  const normalizedStatus = normalizeMasterValue(submittedStatus);
  const currentStatus = normalizeMasterValue(record.healthConditionStatus);
  const status = normalizedStatus === currentStatus
    ? record.healthConditionStatus
    : normalizedStatus === 'bad'
      ? 'Bad'
      : (await HealthCondition.findOne({
        normalizedName: normalizedStatus,
        isActive: true,
        approvalStatus: 'approved',
      }).select('name').lean())?.name;
  if (!status) {
    throw httpError('Select Bad or an active approved Health Condition.', 400);
  }

  const previousStatus = currentStatus;
  const nextStatus = normalizeMasterValue(status);
  const isBad = nextStatus === 'bad';
  if (previousStatus !== nextStatus) {
    record.healthConditionStatus = status;
    record.healthCondition = status;
    record.healthConditionUpdatedAt = new Date();
    record.healthConditionUpdatedBy = request.user._id;
    await record.save();
  }
  if (isBad) {
    const notifications = await notifyHealthConditionBad(record);
    return response.json({
      success: true,
      message: previousStatus === 'bad' ? 'Health condition is already Bad; notification status was checked.' : 'Health condition updated to Bad.',
      data: { inventoryItem: record, notifications },
    });
  }
  if (previousStatus === 'bad') await clearHealthConditionBadNotification(record._id);
  return response.json({
    success: true,
    message: previousStatus === nextStatus ? 'Health condition is unchanged.' : 'Health condition updated.',
    data: { inventoryItem: record },
  });
}
