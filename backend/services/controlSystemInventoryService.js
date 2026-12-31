import { createHash } from 'node:crypto';
import ExcelJS from 'exceljs';
import HealthCondition from '../models/HealthCondition.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import SystemMaster from '../models/SystemMaster.js';
import StorageLocation from '../models/StorageLocation.js';
import User from '../models/User.js';
import { ROLES } from '../config/roles.js';
import { normalizeMasterValue } from '../utils/normalizeMasterValue.js';

const COMMON_HEADERS = [
  'S. No.',
  'System',
  'Sub system',
  'Item Name',
  'Inservice/Spare',
  'Tag No',
  'Location',
  'Model No',
  'Sr. No',
  'Make',
  'Year of Mfg',
  'Year of Installation',
  'Service / Shelf Life',
  'Custodian',
  'PO Ref',
];

export const INVENTORY_HEADERS = Object.freeze({
  standard: [...COMMON_HEADERS, 'Description', 'Firmware Version', 'Serial No', 'Installed Qty', 'Spare QTY', 'Minimum Spare Qty', 'Health condition', 'Remarks'],
  sectionIII: [...COMMON_HEADERS, 'Qty', 'Spares', 'Serial No', 'Installed Qty', 'Spare QTY', 'Minimum Spare Qty', 'Health condition', 'Remarks'],
});

const TEXT_IDENTIFIER_HEADERS = new Set(['Tag No', 'Sr. No', 'PO Ref', 'Serial No']);
const MAX_ROWS = 5000;
const MAX_COLUMNS = 32;
const MAX_CUSTOM_HEADERS = 9;
const MAX_UNCOMPRESSED_BYTES = 40 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 256;

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function cellValue(cell, header) {
  const raw = cell.value;
  if (raw === null || raw === undefined) return { value: '', error: '' };
  if (typeof raw === 'number' && TEXT_IDENTIFIER_HEADERS.has(header)) {
    return { value: String(raw), error: `${header} must be stored as text to preserve leading zeros.` };
  }
  if (raw instanceof Date) return { value: raw.toISOString().slice(0, 10), error: '' };
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
    return { value: String(raw).trim(), error: '' };
  }
  if (raw && (raw.formula || raw.sharedFormula)) {
    return { value: '', error: 'Formula cells are not allowed.' };
  }
  if (raw && Array.isArray(raw.richText)) {
    return { value: raw.richText.map((part) => part.text || '').join('').trim(), error: '' };
  }
  if (raw && typeof raw.text === 'string' && raw.hyperlink) {
    return { value: raw.text.trim(), error: '' };
  }
  return { value: '', error: 'Unsupported cell value.' };
}

function mapHeaderToField(header, variant) {
  const fields = {
    'S. No.': 'sNo',
    System: 'system',
    'Sub system': 'subsystem',
    'Item Name': 'itemName',
    'Inservice/Spare': 'serviceClassification',
    'Tag No': 'tagNumber',
    Location: 'location',
    'Model No': 'modelNumber',
    'Sr. No': 'srNo',
    Make: 'manufacturer',
    'Year of Mfg': 'yearOfMfg',
    'Year of Installation': 'yearOfInstallation',
    'Service / Shelf Life': 'serviceShelfLife',
    Custodian: 'custodianUserId',
    'PO Ref': 'poRef',
    'Installed Qty': 'installedQty',
    'Spare QTY': 'spareQty',
    'Minimum Spare Qty': 'minimumSpareQty',
    'Health condition': 'healthConditionStatus',
    Remarks: 'remarks',
    'Description': 'description',
    'Firmware Version': 'firmwareVersion',
    'Qty': 'qty',
    'Spares': 'spares',
    'Serial No': 'serialNumber',
  };
  if (variant === 'sectionIII' && header === 'Description') return undefined;
  if (variant === 'standard' && header === 'Qty') return undefined;
  return fields[header];
}

function hashRecord(values, variant) {
  return createHash('sha256').update(JSON.stringify({ variant, values })).digest('hex');
}

function validateWorkbookArchive(buffer) {
  if (buffer.length < 22) throw badRequest('The Excel workbook archive is malformed.');
  const endOfSearch = Math.max(0, buffer.length - 22 - 0xffff);
  let endRecordOffset = -1;
  for (let offset = buffer.length - 22; offset >= endOfSearch; offset -= 1) {
    if (buffer.readUInt32LE(offset) !== 0x06054b50) continue;
    const commentLength = buffer.readUInt16LE(offset + 20);
    if (offset + 22 + commentLength === buffer.length) {
      endRecordOffset = offset;
      break;
    }
  }
  if (endRecordOffset < 0) throw badRequest('The Excel workbook archive is malformed.');

  const diskNumber = buffer.readUInt16LE(endRecordOffset + 4);
  const centralDirectoryDisk = buffer.readUInt16LE(endRecordOffset + 6);
  const entriesOnDisk = buffer.readUInt16LE(endRecordOffset + 8);
  const entryCount = buffer.readUInt16LE(endRecordOffset + 10);
  const centralDirectorySize = buffer.readUInt32LE(endRecordOffset + 12);
  const centralDirectoryOffset = buffer.readUInt32LE(endRecordOffset + 16);
  if (diskNumber !== 0 || centralDirectoryDisk !== 0 || entriesOnDisk !== entryCount
    || !entryCount || entryCount > MAX_ZIP_ENTRIES
    || entryCount === 0xffff || centralDirectorySize === 0xffffffff
    || centralDirectoryOffset === 0xffffffff
    || centralDirectoryOffset + centralDirectorySize > endRecordOffset) {
    throw badRequest('The Excel workbook archive contains unsupported or excessive ZIP metadata.');
  }

  const names = new Set();
  let uncompressedBytes = 0;
  let offset = centralDirectoryOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > endRecordOffset || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw badRequest('The Excel workbook archive has an invalid directory entry.');
    }
    const flags = buffer.readUInt16LE(offset + 8);
    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const filenameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const diskStart = buffer.readUInt16LE(offset + 34);
    const entryLength = 46 + filenameLength + extraLength + commentLength;
    if (offset + entryLength > endRecordOffset || diskStart !== 0
      || (flags & 1) !== 0 || ![0, 8].includes(compressionMethod)
      || compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) {
      throw badRequest('The Excel workbook archive contains an unsupported ZIP entry.');
    }
    const name = buffer.toString('utf8', offset + 46, offset + 46 + filenameLength);
    if (!name || name.startsWith('/') || name.includes('\\') || name.includes(':')
      || /[\u0000-\u001f]/.test(name) || name.split('/').includes('..') || names.has(name)) {
      throw badRequest('The Excel workbook archive contains an unsafe or duplicate file path.');
    }
    names.add(name);
    uncompressedBytes += uncompressedSize;
    if (uncompressedBytes > MAX_UNCOMPRESSED_BYTES) {
      throw badRequest('The expanded Excel workbook cannot exceed 40 MB.');
    }
    offset += entryLength;
  }
  if (offset !== centralDirectoryOffset + centralDirectorySize
    || !names.has('[Content_Types].xml')
    || !names.has('xl/workbook.xml')) {
    throw badRequest('The Excel workbook archive is incomplete or invalid.');
  }
}

export function fingerprintInventoryRecord(record, variant) {
  const values = {};
  for (const header of INVENTORY_HEADERS[variant]) {
    const field = mapHeaderToField(header, variant);
    const value = field === 'custodianUserId'
      ? record.custodianUserId || record.custodian
      : field ? record[field] : '';
    values[header] = value === null || value === undefined ? '' : String(value).trim();
  }
  return hashRecord(values, variant);
}

export function createControlSystemReferences({ systems, subsystems, healthConditions, locations, engineers }) {
  const systemsByNormalizedName = new Map();
  const systemsById = new Map();
  const subsystemsBySystemId = new Map();
  const subsystemSystemsConfigured = new Set();
  const healthConditionsByNormalizedName = new Map();
  const locationsBySystem = new Map();
  const custodiansByNormalizedUserId = new Map();

  for (const system of systems) {
    systemsByNormalizedName.set(normalizeMasterValue(system.name), system);
    systemsById.set(String(system._id || system.id), system);
  }
  for (const subsystem of subsystems) {
    const systemId = String(subsystem.system?._id || subsystem.system);
    if (!subsystemsBySystemId.has(systemId)) subsystemsBySystemId.set(systemId, new Map());
    subsystemsBySystemId.get(systemId).set(normalizeMasterValue(subsystem.name), subsystem);
    subsystemSystemsConfigured.add(systemId);
  }
  for (const condition of healthConditions) {
    healthConditionsByNormalizedName.set(normalizeMasterValue(condition.name), condition);
  }
  for (const location of locations) {
    const systemKey = normalizeMasterValue(location.system);
    if (!locationsBySystem.has(systemKey)) locationsBySystem.set(systemKey, new Map());
    locationsBySystem.get(systemKey).set(normalizeMasterValue(location.name), location.name);
  }
  for (const engineer of engineers) {
    custodiansByNormalizedUserId.set(normalizeMasterValue(engineer.userId), engineer);
  }

  return {
    systems,
    systemsByNormalizedName,
    systemsById,
    subsystemsBySystemId,
    subsystemSystemsConfigured,
    healthConditions,
    healthConditionsByNormalizedName,
    locationsBySystem,
    engineers,
    custodiansByNormalizedUserId,
  };
}

function addGlobalWarning(warnings, rowIssues, code, message, rowNumber, managementPath) {
  const warning = warnings.get(code) || { code, message, managementPath, rows: new Set() };
  warning.rows.add(rowNumber);
  warnings.set(code, warning);
  rowIssues.push(code);
}

function referencedSystemForAssignment(assignment, references) {
  if (typeof assignment === 'string') {
    return references.systemsById.get(assignment)
      || references.systemsById.get(normalizeMasterValue(assignment))
      || references.systemsByNormalizedName.get(normalizeMasterValue(assignment));
  }
  if (!assignment || typeof assignment !== 'object') return undefined;

  const objectId = typeof assignment.toHexString === 'function'
    ? assignment.toHexString()
    : assignment._id?.toHexString?.() || assignment._id || assignment.id;
  if (objectId !== undefined && objectId !== null) {
    return references.systemsById.get(normalizeMasterValue(objectId));
  }

  const name = typeof assignment.name === 'string'
    ? assignment.name
    : typeof assignment.system?.name === 'string' ? assignment.system.name : '';
  return name ? references.systemsByNormalizedName.get(normalizeMasterValue(name)) : undefined;
}

export function getAssignedSystemNames(engineer, references) {
  return [...new Set((engineer.assignedSystems || [])
    .map((assignment) => referencedSystemForAssignment(assignment, references))
    .filter(Boolean)
    .map(({ name }) => name))];
}

function suggestSubsystemName(value, candidates) {
  const normalizedValue = normalizeMasterValue(value);
  if (!normalizedValue) return undefined;
  const valueTokens = normalizedValue.split(' ');
  return candidates
    .filter((name) => {
      const normalizedName = normalizeMasterValue(name);
      const nameTokens = normalizedName.split(' ');
      return normalizedName.includes(normalizedValue)
        || normalizedValue.includes(normalizedName)
        || valueTokens.every((token) => nameTokens.includes(token));
    })
    .sort((left, right) => Math.abs(left.length - value.length) - Math.abs(right.length - value.length))[0];
}

export async function parseInventoryWorkbook(buffer, references, { defaultCustodianUserId = '', custodianOverrides = {} } = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4 || buffer.subarray(0, 2).toString('ascii') !== 'PK') {
    throw badRequest('Upload a valid .xlsx workbook.');
  }
  validateWorkbookArchive(buffer);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer, { ignoreNodes: ['extLst'] });
  } catch {
    throw badRequest('The Excel workbook is invalid or could not be read.');
  }
  if (workbook.worksheets.length !== 1) throw badRequest('The workbook must contain exactly one worksheet.');
  const worksheet = workbook.worksheets[0];
  if (worksheet.rowCount > MAX_ROWS + 1 || worksheet.actualColumnCount > MAX_COLUMNS) {
    throw badRequest(`The workbook cannot exceed ${MAX_ROWS} data rows or ${MAX_COLUMNS} columns.`);
  }
  const headerRow = worksheet.getRow(1);
  const headers = [];
  for (let column = 1; column <= headerRow.cellCount; column += 1) {
    const header = headerRow.getCell(column).value;
    headers.push(typeof header === 'string' ? header.trim() : '');
  }
  while (headers.length && !headers[headers.length - 1]) headers.pop();
  const knownHeaders = new Set(Object.values(INVENTORY_HEADERS).flat().map((header) => header.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()));
  const firstCustomIndex = headers.findIndex((header) => !knownHeaders.has(header.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()));
  const standardHeaders = firstCustomIndex < 0 ? headers : headers.slice(0, firstCustomIndex);
  const customHeaders = firstCustomIndex < 0 ? [] : headers.slice(firstCustomIndex);
  const variant = standardHeaders.includes('Qty') ? 'sectionIII' : 'standard';
  const expectedHeaders = INVENTORY_HEADERS[variant];
  const canonicalSubset = expectedHeaders.filter((header) => standardHeaders.includes(header));
  const requiredHeaders = ['System', 'Item Name', 'Custodian', ...(variant === 'sectionIII' ? ['Qty'] : [])];
  if (!standardHeaders.length || canonicalSubset.length !== standardHeaders.length
    || canonicalSubset.some((header, index) => header !== standardHeaders[index])
    || requiredHeaders.some((header) => !standardHeaders.includes(header))) {
    throw badRequest('Column names or order do not match the approved template. Keep all mandatory headings and preserve the order of any optional standard headings included.');
  }
  if (customHeaders.length > MAX_CUSTOM_HEADERS) throw badRequest(`The workbook cannot contain more than ${MAX_CUSTOM_HEADERS} custom headings.`);
  const seenCustomHeaders = new Set();
  for (const header of customHeaders) {
    const normalized = header.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
    if (!header || header.length > 60 || knownHeaders.has(normalized) || seenCustomHeaders.has(normalized)) {
      throw badRequest('Additional column headings must be non-empty, unique, no longer than 60 characters, and different from standard inventory headings.');
    }
    seenCustomHeaders.add(normalized);
  }

  const normalizedRows = [];
  const errors = [];
  const seenFingerprints = new Set();
  const globalWarningsByCode = new Map();
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const rowValues = {};
    const fieldErrors = [];
    let hasValue = false;
    let custodianCellEmpty = true;
    headers.forEach((header, index) => {
      const cell = row.getCell(index + 1);
      const rawValue = cell.value;
      if (header === 'Custodian'
        && rawValue !== null
        && rawValue !== undefined
        && !(typeof rawValue === 'string' && !rawValue.trim())) {
        custodianCellEmpty = false;
      }
      const { value, error } = cellValue(cell, header);
      rowValues[header] = value;
      if (value) hasValue = true;
      if (error) {
        hasValue = true;
        fieldErrors.push(error);
      }
      if (value.length > 500) fieldErrors.push(`${header} cannot exceed 500 characters.`);
    });
    if (!hasValue) continue;

    const rowGlobalIssues = [];
    if (!rowValues.System) fieldErrors.push('System is required.');
    if (!rowValues['Item Name']) fieldErrors.push('Item Name is required.');
    let resolvedSystem = null;
    if (rowValues.System) {
      if (!references.systems.length) {
        addGlobalWarning(
          globalWarningsByCode,
          rowGlobalIssues,
          'system-master-missing',
          'System master configuration is missing. Add and approve the required System records.',
          rowNumber,
          '/generics/system',
        );
      } else {
        resolvedSystem = references.systemsByNormalizedName.get(normalizeMasterValue(rowValues.System));
        if (!resolvedSystem) {
          fieldErrors.push(`System "${rowValues.System}" is not an approved System.`);
        } else {
          rowValues.System = resolvedSystem.name;
        }
      }
    }

    let resolvedSubsystem = null;
    if (rowValues['Sub system'] && resolvedSystem) {
      const systemId = String(resolvedSystem._id || resolvedSystem.id);
      if (!references.subsystemSystemsConfigured.has(systemId)) {
        addGlobalWarning(
          globalWarningsByCode,
          rowGlobalIssues,
          `subsystem-master-missing:${systemId}`,
          `Subsystem master configuration is missing for System "${resolvedSystem.name}".`,
          rowNumber,
          '/generics/system',
        );
      } else {
        const subsystemMap = references.subsystemsBySystemId.get(systemId);
        resolvedSubsystem = subsystemMap?.get(normalizeMasterValue(rowValues['Sub system']));
        if (!resolvedSubsystem) {
          const approvedNames = [...(subsystemMap?.values() || [])]
            .map(({ name }) => name)
            .sort((left, right) => left.localeCompare(right));
          const suggestion = suggestSubsystemName(rowValues['Sub system'], approvedNames);
          const expectedNames = approvedNames.length > 20
            ? `${approvedNames.slice(0, 20).join(', ')} and ${approvedNames.length - 20} more`
            : approvedNames.join(', ');
          fieldErrors.push(
            `Sub system "${rowValues['Sub system']}" is not approved under System "${resolvedSystem.name}".`
            + (suggestion ? ` Did you mean "${suggestion}"?` : '')
            + (expectedNames ? ` Approved Sub System values: ${expectedNames}.` : ''),
          );
        } else {
          rowValues['Sub system'] = resolvedSubsystem.name;
        }
      }
    }

    if (rowValues.Location && resolvedSystem) {
      const locations = references.locationsBySystem.get(normalizeMasterValue(resolvedSystem.name));
      const location = locations?.get(normalizeMasterValue(rowValues.Location));
      if (!location) fieldErrors.push('Location is not an approved location for this System.');
      else rowValues.Location = location;
    }

    if (rowValues['Health condition']) {
      if (normalizeMasterValue(rowValues['Health condition']) === 'bad') {
        rowValues['Health condition'] = 'Bad';
      } else if (!references.healthConditions.length) {
        addGlobalWarning(
          globalWarningsByCode,
          rowGlobalIssues,
          'health-condition-master-missing',
          'Health Condition master configuration is missing. Add and approve the official condition values.',
          rowNumber,
          '/generics/system?tab=healthConditions',
        );
      } else {
        const condition = references.healthConditionsByNormalizedName.get(normalizeMasterValue(rowValues['Health condition']));
        if (!condition) {
          fieldErrors.push(`Health condition "${rowValues['Health condition']}" is not approved.`);
        } else {
          rowValues['Health condition'] = condition.name;
        }
      }
    }

    const custodianWasBlank = custodianCellEmpty;
    const overrideUserId = custodianOverrides[String(rowNumber)] || '';
    const selectedCustodianId = custodianWasBlank
      ? overrideUserId || defaultCustodianUserId
      : rowValues.Custodian;
    const custodianAssignedBy = custodianWasBlank
      ? overrideUserId ? 'row override' : defaultCustodianUserId ? 'default' : ''
      : 'Excel';
    let resolvedCustodian = null;
    if (!selectedCustodianId) {
      fieldErrors.push('Custodian User ID is required. Select a default or row-level Engineer.');
      if (custodianWasBlank && !references.engineers.some(({ isActive }) => isActive)) {
        addGlobalWarning(
          globalWarningsByCode,
          rowGlobalIssues,
          'active-engineers-missing',
          'No active Engineer accounts are configured. Create or activate an Engineer account before importing.',
          rowNumber,
          '/generics/access-control',
        );
      }
    } else {
      resolvedCustodian = references.custodiansByNormalizedUserId.get(normalizeMasterValue(selectedCustodianId));
      if (!resolvedCustodian) {
        fieldErrors.push(`Custodian User ID "${selectedCustodianId}" does not match an Engineer account.`);
      } else if (!resolvedCustodian.isActive) {
        fieldErrors.push(`Engineer "${resolvedCustodian.userId}" is inactive and cannot be assigned as Custodian.`);
        resolvedCustodian = null;
      } else {
        rowValues.Custodian = resolvedCustodian.userId;
      }
    }

    for (const header of ['Year of Mfg', 'Year of Installation']) {
      if (rowValues[header] && !/^\d{4}$/.test(rowValues[header])) {
        fieldErrors.push(`${header} must be a four-digit year.`);
      }
    }

    const record = {};
    for (const header of headers) {
      const field = mapHeaderToField(header, variant);
      if (field) record[field] = rowValues[header];
    }
    if (customHeaders.length) {
      record.customFields = Object.fromEntries(customHeaders.map((header) => [header, rowValues[header]]));
    }
    record.healthCondition = record.healthConditionStatus || '';
    if (resolvedCustodian) {
      record.custodian = resolvedCustodian.userId;
      record.custodianUser = resolvedCustodian._id;
      record.custodianUserId = resolvedCustodian.userId;
      record.custodianName = resolvedCustodian.name;
    }
    for (const header of ['Installed Qty', 'Spare QTY', 'Minimum Spare Qty']) {
      const field = mapHeaderToField(header, variant);
      if (!rowValues[header]) {
        delete record[field];
      } else if (!/^\d+(?:\.\d+)?$/.test(rowValues[header])) {
        fieldErrors.push(`${header} must be a non-negative number.`);
        delete record[field];
      } else {
        record[field] = Number(rowValues[header]);
      }
    }
    if (variant === 'sectionIII') {
      if (!rowValues.Qty) {
        fieldErrors.push('Qty is required for the Section III variant.');
      } else if (!/^\d+(?:\.\d+)?$/.test(rowValues.Qty)) {
        fieldErrors.push('Qty must be a non-negative number.');
      } else {
        record.qty = Number(rowValues.Qty);
      }
    }
    const fingerprintValues = Object.fromEntries([...INVENTORY_HEADERS[variant], ...customHeaders]
      .map((header) => [header, rowValues[header] ?? '']));
    if (variant === 'sectionIII' && record.qty !== undefined) fingerprintValues.Qty = String(record.qty);
    const fingerprint = hashRecord(fingerprintValues, variant);
    if (seenFingerprints.has(fingerprint)) fieldErrors.push('This is an exact duplicate row in the uploaded file.');
    seenFingerprints.add(fingerprint);
    record.recordFingerprint = fingerprint;
    record.subsystem = record.subsystem || '';
    record.sectionVariant = variant;

    const previewRow = {
      rowNumber,
      ...rowValues,
      custodianName: resolvedCustodian?.name || '',
      custodianWasBlank,
      custodianAssignedBy,
      globalIssues: [...new Set(rowGlobalIssues)],
      errors: fieldErrors,
    };
    const assignment = resolvedCustodian && resolvedSystem ? {
      engineerId: resolvedCustodian._id,
      userId: resolvedCustodian.userId,
      systemId: resolvedSystem._id || resolvedSystem.id,
      systemName: resolvedSystem.name,
      subsystemName: resolvedSubsystem?.name || '',
    } : null;
    normalizedRows.push({ record, previewRow, fingerprint, assignment });
    if (fieldErrors.length) errors.push({ rowNumber, messages: [...new Set(fieldErrors)] });
  }

  if (!normalizedRows.length) throw badRequest('The worksheet has no inventory rows to import.');
  return {
    variant,
    headers,
    fileHash: createHash('sha256').update(buffer).digest('hex'),
    rows: normalizedRows,
    previewRows: normalizedRows.map(({ previewRow }) => previewRow),
    errors,
    globalWarnings: [...globalWarningsByCode.values()].map(({ rows: affectedRows, ...warning }) => ({
      ...warning,
      rows: [...affectedRows].sort((left, right) => left - right),
    })),
    totalRows: normalizedRows.length,
  };
}

export async function createInventoryTemplate(variant, requestedCustomHeaders = [], requestedExcludedHeaders = []) {
  const headers = INVENTORY_HEADERS[variant];
  if (!headers) throw badRequest('Select a supported Excel template variant.');
  if (!Array.isArray(requestedCustomHeaders) || requestedCustomHeaders.length > MAX_CUSTOM_HEADERS) {
    throw badRequest(`Add no more than ${MAX_CUSTOM_HEADERS} custom headings.`);
  }
  if (!Array.isArray(requestedExcludedHeaders)) throw badRequest('Excluded standard headings must be submitted as an array.');
  const requiredHeaders = ['System', 'Item Name', 'Custodian', ...(variant === 'sectionIII' ? ['Qty'] : [])];
  const excludedKeys = requestedExcludedHeaders.map((header) => typeof header === 'string' ? header.trim().toLocaleLowerCase() : '');
  if (new Set(excludedKeys).size !== excludedKeys.length
    || requestedExcludedHeaders.some((header) => !headers.includes(header) || requiredHeaders.includes(header))) {
    throw badRequest('Only optional standard columns can be removed from the template. Mandatory or unknown headings cannot be removed.');
  }
  const excludedSet = new Set(requestedExcludedHeaders);
  const selectedHeaders = headers.filter((header) => !excludedSet.has(header));
  if (selectedHeaders.length + requestedCustomHeaders.length > MAX_COLUMNS) throw badRequest(`The resulting workbook cannot exceed ${MAX_COLUMNS} columns.`);
  const customHeaders = requestedCustomHeaders.map((header) => typeof header === 'string' ? header.normalize('NFKC').trim().replace(/\s+/g, ' ') : '');
  const standardKeys = new Set(Object.values(INVENTORY_HEADERS).flat().map((header) => header.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()));
  const customKeys = customHeaders.map((header) => header.toLocaleLowerCase());
  if (customHeaders.some((header) => !header || header.length > 60 || standardKeys.has(header.toLocaleLowerCase()))
    || new Set(customKeys).size !== customKeys.length) {
    throw badRequest('Additional column headings must be non-empty, unique, no longer than 60 characters, and different from standard inventory headings.');
  }
  const allHeaders = [...selectedHeaders, ...customHeaders];
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'DSCMS';
  const worksheet = workbook.addWorksheet('Control Systems Inventory');
  worksheet.addRow(allHeaders);
  worksheet.views = [{ state: 'frozen', ySplit: 1 }];
  worksheet.autoFilter = { from: 'A1', to: `${worksheet.getColumn(allHeaders.length).letter}1` };
  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B5B' } };
  headerRow.alignment = { vertical: 'middle', wrapText: true };
  headerRow.height = 30;
  allHeaders.forEach((header, index) => {
    const column = worksheet.getColumn(index + 1);
    column.width = Math.max(14, Math.min(28, header.length + 4));
    if (TEXT_IDENTIFIER_HEADERS.has(header)) column.numFmt = '@';
    const required = ['System', 'Item Name', 'Custodian'].includes(header)
      || (variant === 'sectionIII' && header === 'Qty');
    const note = required
      ? 'MANDATORY. ' + (header === 'Custodian'
        ? 'Enter the active Engineer User ID assigned to this System and Sub system. You may leave this blank and assign an eligible Engineer during preview.'
        : header === 'Qty'
          ? 'Enter a non-negative number.'
          : 'This value is required for every inventory row.')
      : customHeaders.includes(header)
        ? 'OPTIONAL CUSTOM FIELD. Added by an administrator for local reporting or tracking. Values are retained with the imported inventory record.'
        : 'OPTIONAL. Leave blank when the value is not available. Keep the approved column heading and order unchanged.';
    headerRow.getCell(index + 1).note = { texts: [{ text: note }], author: 'DSCMS' };
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function getInventoryHeaders(variant) {
  return INVENTORY_HEADERS[variant];
}

export function getInventoryTemplateOptions() {
  return Object.fromEntries(Object.entries(INVENTORY_HEADERS).map(([variant, headers]) => [variant, {
    headers,
    mandatoryHeaders: ['System', 'Item Name', 'Custodian', ...(variant === 'sectionIII' ? ['Qty'] : [])],
  }]));
}

export async function getControlSystemReferenceData() {
  const systems = await SystemMaster.find({ isActive: true, approvalStatus: 'approved' })
    .select('_id name')
    .lean();
  const systemIds = systems.map(({ _id }) => _id);
  const [subsystems, healthConditions, locations, engineers] = await Promise.all([
    systemIds.length
      ? SubsystemMaster.find({ system: { $in: systemIds }, isActive: true, approvalStatus: 'approved' })
        .select('_id system name')
        .lean()
      : [],
    HealthCondition.find({ isActive: true, approvalStatus: 'approved' })
      .select('_id name')
      .lean(),
    StorageLocation.find({ section: 'Control System', isActive: true })
      .select('system name')
      .lean(),
    User.find({ role: ROLES.ENGINEER })
      .select('_id userId name isActive assignedSystems assignedSubSystems')
      .lean(),
  ]);
  return createControlSystemReferences({ systems, subsystems, healthConditions, locations, engineers });
}
