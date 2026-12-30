import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import test from 'node:test';
import {
  INVENTORY_HEADERS,
  createControlSystemReferences,
  createInventoryTemplate,
  fingerprintInventoryRecord,
  parseInventoryWorkbook,
} from '../services/controlSystemInventoryService.js';
import InventoryItem from '../models/InventoryItem.js';
import InventoryImport from '../models/InventoryImport.js';
import HealthCondition from '../models/HealthCondition.js';
import StorageLocation from '../models/StorageLocation.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import SystemMaster from '../models/SystemMaster.js';
import User from '../models/User.js';
import { confirmImport, previewImport } from '../controllers/controlSystemInventoryController.js';

const SYSTEM_ID = '111111111111111111111111';
const OTHER_SYSTEM_ID = '222222222222222222222222';
const ENGINEER_ID = 'eeeeeeeeeeeeeeeeeeeeeeee';

function referenceData(overrides = {}) {
  const systems = overrides.systems || [{ _id: SYSTEM_ID, name: 'Control system' }];
  const subsystems = overrides.subsystems || [{ _id: '333333333333333333333333', system: SYSTEM_ID, name: 'Cryo' }];
  const healthConditions = overrides.healthConditions || [{ _id: '444444444444444444444444', name: 'Good' }];
  const locations = overrides.locations || [{ system: 'Control system', name: 'Room 1' }];
  const engineers = overrides.engineers || [{
    _id: ENGINEER_ID,
    userId: 'ENG001',
    name: 'Control Systems Engineer 01',
    isActive: true,
    assignedSystems: ['Control system'],
  }];
  return createControlSystemReferences({ systems, subsystems, healthConditions, locations, engineers });
}

async function workbookBuffer(variant, rows, { formulaCell } = {}) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Inventory');
  worksheet.addRow(INVENTORY_HEADERS[variant]);
  for (const values of rows) {
    worksheet.addRow(INVENTORY_HEADERS[variant].map((header) => values[header] ?? ''));
  }
  if (formulaCell) worksheet.getCell(formulaCell).value = { formula: '1+1' };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

const standardRow = {
  'S. No.': '1',
  System: 'Control system',
  'Sub system': 'Cryo',
  'Item Name': 'Controller',
  'Inservice/Spare': 'Inservice',
  'Tag No': 'TAG-001',
  Location: 'Room 1',
  'Model No': 'CTRL-01',
  'Sr. No': 'SER-01',
  Make: 'Test Maker',
  'Year of Mfg': '2020',
  'Year of Installation': '2021',
  'Service / Shelf Life': '10 years',
  Custodian: 'ENG001',
  'PO Ref': 'PO-01',
  Description: 'Control unit',
  'Firmware Version': '2.1',
  'Serial No': 'SN-01',
  'Installed Qty': 2,
  'Spare QTY': 3,
  'Minimum Spare Qty': 1,
  'Health condition': 'GOOD',
  Remarks: 'Requires inspection',
};

const CONFIRMED_STANDARD_HEADERS = [
  'S. No.', 'System', 'Sub system', 'Item Name', 'Inservice/Spare', 'Tag No', 'Location',
  'Model No', 'Sr. No', 'Make', 'Year of Mfg', 'Year of Installation', 'Service / Shelf Life',
  'Custodian', 'PO Ref', 'Description', 'Firmware Version', 'Serial No', 'Installed Qty',
  'Spare QTY', 'Minimum Spare Qty', 'Health condition', 'Remarks',
];

test('preserves the exact confirmed 23-column standard template and the Section III variant', async () => {
  assert.deepEqual(INVENTORY_HEADERS.standard, CONFIRMED_STANDARD_HEADERS);
  assert.equal(INVENTORY_HEADERS.standard.length, 23);
  for (const variant of Object.keys(INVENTORY_HEADERS)) {
    const buffer = await createInventoryTemplate(variant);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    assert.deepEqual(workbook.worksheets[0].getRow(1).values.slice(1), INVENTORY_HEADERS[variant]);
  }
});

test('recognizes Control system and parent-linked Cryo case-insensitively and canonicalizes values', async () => {
  const row = {
    ...standardRow,
    System: '  CONTROL   SYSTEM ',
    'Sub system': ' cryo ',
    'Health condition': 'gOoD',
  };
  const parsed = await parseInventoryWorkbook(await workbookBuffer('standard', [row]), referenceData());
  assert.equal(parsed.totalRows, 1);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.rows[0].record.system, 'Control system');
  assert.equal(parsed.rows[0].record.subsystem, 'Cryo');
  assert.equal(parsed.rows[0].record.healthConditionStatus, 'Good');
  assert.equal(parsed.rows[0].record.custodian, 'ENG001');
  assert.equal(parsed.rows[0].record.custodianUserId, 'ENG001');
  assert.equal(parsed.rows[0].record.custodianUser, ENGINEER_ID);
  assert.equal(parsed.rows[0].record.custodianName, 'Control Systems Engineer 01');
  assert.equal(parsed.rows[0].previewRow.custodianName, 'Control Systems Engineer 01');
  assert.equal(parsed.rows[0].record.installedQty, 2);
  assert.equal(parsed.rows[0].record.spareQty, 3);
  assert.equal(parsed.rows[0].record.minimumSpareQty, 1);
  assert.equal(parsed.rows[0].record.qty, undefined);
  assert.equal(parsed.rows[0].record.spares, undefined);
  assert.equal(parsed.rows[0].record.description, 'Control unit');
  assert.equal(parsed.rows[0].record.firmwareVersion, '2.1');
  assert.equal(parsed.rows[0].record.serialNumber, 'SN-01');
  assert.equal(fingerprintInventoryRecord(parsed.rows[0].record, 'standard'), parsed.rows[0].fingerprint);
});

test('rejects a subsystem that exists only under a different System', async () => {
  const references = referenceData({
    systems: [
      { _id: SYSTEM_ID, name: 'Control system' },
      { _id: OTHER_SYSTEM_ID, name: 'Other system' },
    ],
    subsystems: [
      { _id: '333333333333333333333333', system: SYSTEM_ID, name: 'Cryo' },
      { _id: '555555555555555555555555', system: OTHER_SYSTEM_ID, name: 'Valve' },
    ],
  });
  const parsed = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    'Sub system': 'Valve',
  }]), references);
  assert.ok(parsed.errors[0].messages.some((message) => message.includes('not approved under System "Control system"')));
});

test('suggests the approved parent-linked Sub System without changing the uploaded value', async () => {
  const parsed = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    System: 'Control System',
    'Sub system': 'Cryo',
  }]), referenceData({
    subsystems: [{ _id: '333333333333333333333333', system: SYSTEM_ID, name: 'Cryo PLC Hardware' }],
  }));
  const messages = parsed.errors[0].messages.join(' ');
  assert.match(messages, /Did you mean "Cryo PLC Hardware"\?/);
  assert.match(messages, /Approved Sub System values: Cryo PLC Hardware/);
  assert.equal(parsed.rows[0].previewRow['Sub system'], 'Cryo');
});

test('reports missing System or Subsystem configuration without false relationship errors', async () => {
  const unknownSystem = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    System: 'Unconfigured',
  }]), referenceData());
  assert.ok(unknownSystem.errors[0].messages.some((message) => message.includes('System "Unconfigured" is not an approved System')));
  assert.ok(!unknownSystem.errors[0].messages.some((message) => message.includes('not approved under System')));

  const noSystems = await parseInventoryWorkbook(await workbookBuffer('standard', [standardRow]), referenceData({
    systems: [],
    subsystems: [],
  }));
  assert.ok(noSystems.globalWarnings.some((warning) => warning.code === 'system-master-missing'));
  assert.ok(!noSystems.errors.some(({ messages }) => messages.some((message) => message.includes('not approved under System'))));
  assert.ok(!noSystems.globalWarnings.some((warning) => warning.code.startsWith('subsystem-master-missing')));

  const noSubsystems = await parseInventoryWorkbook(await workbookBuffer('standard', [standardRow]), referenceData({
    subsystems: [],
  }));
  assert.ok(noSubsystems.globalWarnings.some((warning) => warning.code.startsWith('subsystem-master-missing')));
  assert.ok(!noSubsystems.errors.some(({ messages }) => messages.some((message) => message.includes('not approved under System'))));
});

test('accepts health conditions only when an approved value exists and resolves an active Engineer ID', async () => {
  const parsed = await parseInventoryWorkbook(await workbookBuffer('standard', [standardRow]), referenceData());
  assert.equal(parsed.errors.length, 0);

  const noConditions = await parseInventoryWorkbook(await workbookBuffer('standard', [standardRow]), referenceData({
    healthConditions: [],
  }));
  assert.ok(noConditions.globalWarnings.some((warning) => warning.code === 'health-condition-master-missing'));

  const differentCondition = await parseInventoryWorkbook(await workbookBuffer('standard', [standardRow]), referenceData({
    healthConditions: [{ name: 'Poor' }],
  }));
  assert.ok(differentCondition.errors[0].messages.some((message) => message.includes('Health condition "GOOD" is not approved')));

  const unknownEngineer = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    Custodian: 'ENG999',
  }]), referenceData());
  assert.ok(unknownEngineer.errors[0].messages.some((message) => message.includes('does not match an Engineer account')));
});

test('accepts Bad as a built-in Excel health condition without a Health Condition master', async () => {
  const parsed = await parseInventoryWorkbook(
    await workbookBuffer('standard', [{ ...standardRow, 'Health condition': ' bad ' }]),
    referenceData({ healthConditions: [] }),
  );
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.rows[0].record.healthConditionStatus, 'Bad');
});

test('aggregates global master configuration warnings and marks each affected row', async () => {
  const parsed = await parseInventoryWorkbook(await workbookBuffer('standard', [
    standardRow,
    { ...standardRow, 'S. No.': '2', 'Item Name': 'Second controller', 'Tag No': 'TAG-002' },
  ]), referenceData({ systems: [], subsystems: [], healthConditions: [] }));

  assert.equal(parsed.globalWarnings.length, 2);
  assert.deepEqual(parsed.globalWarnings.find(({ code }) => code === 'system-master-missing').rows, [2, 3]);
  assert.deepEqual(parsed.globalWarnings.find(({ code }) => code === 'health-condition-master-missing').rows, [2, 3]);
  assert.deepEqual(parsed.previewRows[0].globalIssues.sort(), [
    'health-condition-master-missing',
    'system-master-missing',
  ]);
  assert.equal(parsed.errors.length, 0);
});

test('fills blank Custodian cells from defaults and row overrides without replacing explicit IDs', async () => {
  const engineers = [
    { _id: ENGINEER_ID, userId: 'ENG001', name: 'Engineer One', isActive: true, assignedSystems: ['Control system'] },
    { _id: 'ffffffffffffffffffffffff', userId: 'ENG002', name: 'Engineer Two', isActive: true, assignedSystems: ['Control system'] },
  ];
  const rows = [
    { ...standardRow, Custodian: '' },
    { ...standardRow, 'S. No.': '2', 'Item Name': 'Second controller', 'Tag No': 'TAG-002', Custodian: '' },
    { ...standardRow, 'S. No.': '3', 'Item Name': 'Third controller', 'Tag No': 'TAG-003', Custodian: 'ENG001' },
  ];
  const parsed = await parseInventoryWorkbook(
    await workbookBuffer('standard', rows),
    referenceData({ engineers }),
    { defaultCustodianUserId: 'ENG001', custodianOverrides: { 3: 'ENG002', 4: 'ENG002' } },
  );
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.rows[0].record.custodianUserId, 'ENG001');
  assert.equal(parsed.rows[1].record.custodianUserId, 'ENG002');
  assert.equal(parsed.rows[2].record.custodianUserId, 'ENG001');
  assert.equal(parsed.rows[2].previewRow.custodianAssignedBy, 'Excel');
});

test('rejects inactive, missing, or system-unauthorized Custodian Engineers', async () => {
  const inactive = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    Custodian: 'ENG001',
  }]), referenceData({ engineers: [{
    _id: ENGINEER_ID,
    userId: 'ENG001',
    name: 'Inactive Engineer',
    isActive: false,
    assignedSystems: ['Control system'],
  }] }));
  assert.ok(inactive.errors[0].messages.some((message) => message.includes('is inactive')));

  const unauthorized = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    Custodian: 'ENG001',
  }]), referenceData({ engineers: [{
    _id: ENGINEER_ID,
    userId: 'ENG001',
    name: 'Other System Engineer',
    isActive: true,
    assignedSystems: ['Other system'],
  }] }));
  assert.ok(unauthorized.errors[0].messages.some((message) => message.includes('not assigned to System "Control system"')));

  const missing = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    Custodian: 'ENG404',
  }]), referenceData());
  assert.ok(missing.errors[0].messages.some((message) => message.includes('does not match an Engineer account')));
});

test('rejects a Custodian who is assigned to the System but not the selected Subsystem', async () => {
  const parsed = await parseInventoryWorkbook(await workbookBuffer('standard', [standardRow]), referenceData({
    engineers: [{
      _id: ENGINEER_ID,
      userId: 'ENG001',
      name: 'System-only Engineer',
      isActive: true,
      assignedSystems: ['Control system'],
      assignedSubSystems: ['Valve'],
    }],
  }));
  assert.ok(parsed.errors[0].messages.some((message) => (
    message.includes('not assigned to Subsystem "Cryo" under System "Control system"')
  )));
});

test('matches Engineer system assignments stored as ObjectIds, IDs, or populated System objects', async () => {
  const assignmentShapes = [
    new mongoose.Types.ObjectId(SYSTEM_ID),
    SYSTEM_ID,
    { _id: new mongoose.Types.ObjectId(SYSTEM_ID), name: 'Control System' },
  ];
  for (const assignedSystem of assignmentShapes) {
    const parsed = await parseInventoryWorkbook(await workbookBuffer('standard', [{
      ...standardRow,
      System: 'Control System',
      Custodian: 'SH1234',
    }]), referenceData({
      engineers: [{
        _id: ENGINEER_ID,
        userId: 'SH1234',
        name: 'Assigned Engineer',
        role: 'Engineer',
        isActive: true,
        assignedSystems: [assignedSystem],
      }],
    }));
    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.rows[0].record.custodianUserId, 'SH1234');
  }

  const mismatchedReference = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    Custodian: 'SH1234',
  }]), referenceData({
    engineers: [{
      _id: ENGINEER_ID,
      userId: 'SH1234',
      name: 'Incorrect Reference Engineer',
      isActive: true,
      assignedSystems: [{ _id: OTHER_SYSTEM_ID, name: 'Control System' }],
    }],
  }));
  assert.ok(mismatchedReference.errors[0].messages.some((message) => message.includes('not assigned to System "Control system"')));
});

test('keeps Section III quantity separate from installed and spare quantities', async () => {
  const parsed = await parseInventoryWorkbook(await workbookBuffer('sectionIII', [{
    ...standardRow,
    Qty: 4,
    Spares: 'Field spare',
  }]), referenceData());
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.rows[0].record.qty, 4);
  assert.equal(parsed.rows[0].record.spares, 'Field spare');
  assert.equal(parsed.rows[0].record.installedQty, 2);
  assert.equal(parsed.rows[0].record.spareQty, 3);
  assert.equal(fingerprintInventoryRecord(parsed.rows[0].record, 'sectionIII'), parsed.rows[0].fingerprint);
});

test('rejects negative quantities, numeric identifiers, duplicate rows, and formula cells', async () => {
  const negativeQuantity = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    'Spare QTY': -1,
  }]), referenceData());
  assert.ok(negativeQuantity.errors[0].messages.some((message) => message.includes('Spare QTY must be a non-negative number')));

  const numericIdentifier = await parseInventoryWorkbook(await workbookBuffer('standard', [{
    ...standardRow,
    'Tag No': 123,
  }]), referenceData());
  assert.ok(numericIdentifier.errors[0].messages.some((message) => message.includes('must be stored as text')));

  const duplicates = await parseInventoryWorkbook(await workbookBuffer('standard', [standardRow, standardRow]), referenceData());
  assert.ok(duplicates.errors.some(({ messages }) => messages.some((message) => message.includes('exact duplicate row'))));

  const formula = await parseInventoryWorkbook(await workbookBuffer('standard', [standardRow], { formulaCell: 'D2' }), referenceData());
  assert.ok(formula.errors[0].messages.some((message) => message.includes('Formula cells are not allowed')));

  const formulaCustodian = await parseInventoryWorkbook(
    await workbookBuffer('standard', [{ ...standardRow, Custodian: '' }], { formulaCell: 'N2' }),
    referenceData(),
    { defaultCustodianUserId: 'ENG001' },
  );
  assert.equal(formulaCustodian.rows[0].previewRow.custodianWasBlank, false);
  assert.equal(formulaCustodian.rows[0].record.custodianUserId, '');
  assert.ok(formulaCustodian.errors[0].messages.some((message) => message.includes('Formula cells are not allowed')));
});

test('rejects imported workbooks with unapproved headers and keeps inventory schema valid', async () => {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Inventory').addRow(['System', 'Item Name']);
  await assert.rejects(
    parseInventoryWorkbook(Buffer.from(await workbook.xlsx.writeBuffer()), referenceData()),
    /Column names or order do not match/,
  );
  const record = new InventoryItem({
    section: 'Control System',
    system: 'Control system',
    itemName: 'Controller',
    importId: '0123456789abcdef01234567',
  });
  await record.validate();
});

test('validation failure records an attempt without entering the inventory write path', async () => {
  const mocks = [
    [InventoryImport, 'findOne', InventoryImport.findOne],
    [InventoryImport, 'findOneAndUpdate', InventoryImport.findOneAndUpdate],
    [InventoryImport, 'create', InventoryImport.create],
    [InventoryItem, 'find', InventoryItem.find],
    [InventoryItem, 'insertMany', InventoryItem.insertMany],
    [SystemMaster, 'find', SystemMaster.find],
    [SubsystemMaster, 'find', SubsystemMaster.find],
    [HealthCondition, 'find', HealthCondition.find],
    [StorageLocation, 'find', StorageLocation.find],
    [User, 'find', User.find],
  ];
  const state = {
    inventoryWrites: 0,
    historyWrites: 0,
    history: null,
    existingRecords: [],
    systems: [{ _id: SYSTEM_ID, name: 'Control system' }],
    subsystems: [{ _id: '333333333333333333333333', system: SYSTEM_ID, name: 'Cryo' }],
    healthConditions: [{ name: 'Good' }],
    locations: [{ system: 'Control system', name: 'Room 1' }],
    engineers: [{
      _id: ENGINEER_ID,
      userId: 'ENG001',
      name: 'Engineer',
      isActive: true,
      assignedSystems: ['Control system'],
    }],
  };
  function query(value) {
    return {
      select() { return this; },
      lean() { return Promise.resolve(value); },
      then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
    };
  }
  try {
    InventoryImport.findOne = (filter) => {
      const committedStatuses = filter.status?.$in;
      return query(committedStatuses && !committedStatuses.includes(state.history?.status) ? null : state.history);
    };
    InventoryImport.create = async ([record]) => {
      state.historyWrites += 1;
      state.history = { ...record, __v: 0 };
      return [state.history];
    };
    InventoryImport.findOneAndUpdate = async (filter, update) => {
      if (!state.history || String(filter._id) !== String(state.history._id)) return null;
      Object.assign(state.history, update.$set);
      state.history.attempts.push(update.$push.attempts);
      state.history.__v += update.$inc.__v;
      return state.history;
    };
    InventoryItem.find = () => query(state.existingRecords);
    InventoryItem.insertMany = async () => { state.inventoryWrites += 1; };
    SystemMaster.find = () => query(state.systems);
    SubsystemMaster.find = () => query(state.subsystems);
    HealthCondition.find = () => query(state.healthConditions);
    StorageLocation.find = () => query(state.locations);
    User.find = () => query(state.engineers);

    const blankCustodianFile = await workbookBuffer('standard', [{ ...standardRow, Custodian: '' }]);
    const previewResponse = {
      statusCode: 200,
      json(body) { this.body = body; return this; },
    };
    await previewImport({
      file: { buffer: blankCustodianFile, originalname: 'blank-custodian.xlsx' },
      body: { defaultCustodianUserId: 'ENG001', custodianOverrides: '{}' },
      user: { role: 'Supervisor' },
    }, previewResponse);
    assert.equal(previewResponse.body.data.preview.canImport, true);
    assert.equal(previewResponse.body.data.preview.rows[0].Custodian, 'ENG001');

    const file = await workbookBuffer('standard', [standardRow]);
    const duplicateCandidate = await parseInventoryWorkbook(file, referenceData());
    state.existingRecords = [duplicateCandidate.rows[0].record];
    const request = {
      file: { buffer: file, originalname: 'invalid-custodian.xlsx' },
      user: {
        _id: ENGINEER_ID,
        userId: 'SUP001',
        name: 'Test Supervisor',
        role: 'Supervisor',
      },
    };
    const response = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };

    await confirmImport(request, response);
    assert.equal(response.statusCode, 422);
    assert.equal(state.historyWrites, 1);
    assert.equal(state.inventoryWrites, 0);
    assert.equal(response.body.data.import.status, 'validation_failed');
    assert.match(response.body.data.preview.errors[0].messages[0], /identical inventory record/);

    await confirmImport(request, response);
    assert.equal(response.statusCode, 422);
    assert.equal(state.historyWrites, 1);
    assert.equal(state.history.attempts.length, 2);
    assert.equal(state.history.attempts[1].attemptNumber, 2);
    assert.equal(state.inventoryWrites, 0);

    state.history.status = 'imported';
    await confirmImport(request, response);
    assert.equal(response.statusCode, 409);
    assert.match(response.body.message, /already imported/);
    assert.equal(state.history.attempts.length, 2);
  } finally {
    for (const [model, method, original] of mocks) model[method] = original;
  }
});
