import Item from '../models/Item.js';
import ItemIssueRequest from '../models/ItemIssueRequest.js';
import InventoryItem from '../models/InventoryItem.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import SystemMaster from '../models/SystemMaster.js';
import User from '../models/User.js';
import { ROLES } from '../config/roles.js';
import { normalizeMasterValue } from '../utils/normalizeMasterValue.js';
import { reserveSequenceRange } from './counterService.js';
import { decideIssue, postIssue, submitIssue } from './issueWorkflowService.js';
import { consumeAvailableStock, ensureAvailableStock, getStockSnapshots } from './stockService.js';
import { assertRecordInSection, assertRecordOwnerOrAdministrator, getSectionRecordFilter } from '../utils/recordAuthorization.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function requestQuery(query) {
  return query
    .populate('requestedBy', 'userId name')
    .populate('approvedBy', 'userId name role')
    .populate('createdBy', 'userId name')
    .populate('updatedBy', 'userId name')
    .populate('submittedBy', 'userId name')
    .populate('postedBy', 'userId name')
    .populate('items.item', 'itemCode description unitOfMeasure itemType');
}

async function validateUsers(requestedById, actor) {
  const requestedBy = await User.findOne({ _id: requestedById, isActive: true }).select('_id section');
  if (!requestedBy) throw httpError('Select an active requesting user.', 400);
  if (actor.role !== 'Administrative' && requestedBy.section !== actor.section) {
    throw httpError('Requesters must belong to your section.', 403);
  }
  return requestedBy;
}

async function resolveRequestCustodian(systemName, subsystemName, requestedCustodianId) {
  const systems = await SystemMaster.find({ isActive: true, approvalStatus: 'approved' }).select('_id name').lean();
  const system = systems.find(({ name }) => normalizeMasterValue(name) === normalizeMasterValue(systemName));
  if (!system) throw httpError('Select an active, approved System.', 400);

  const subsystems = await SubsystemMaster.find({
    system: system._id,
    isActive: true,
    approvalStatus: 'approved',
  }).select('_id name').lean();
  const subsystem = subsystems.find(({ name }) => normalizeMasterValue(name) === normalizeMasterValue(subsystemName));
  if (!subsystem) throw httpError('Select an active, approved Subsystem under the selected System.', 400);

  const custodianIds = await InventoryItem.distinct('custodianUser', {
    section: 'Control System',
    system: system.name,
    subsystem: subsystem.name,
    importId: { $exists: true },
    custodianUser: { $exists: true, $ne: null },
  });
  const custodians = await User.find({
    _id: { $in: custodianIds },
    role: ROLES.ENGINEER,
    isActive: true,
  }).select('_id userId name email').sort({ name: 1 }).lean();
  if (!custodians.length) {
    throw httpError('No active Engineer Custodian is mapped to this System and Subsystem in the imported inventory.', 409);
  }

  const custodian = requestedCustodianId
    ? custodians.find(({ _id }) => _id.toString() === requestedCustodianId)
    : custodians.length === 1 ? custodians[0] : null;
  if (!custodian) {
    throw httpError(custodians.length > 1
      ? 'This Subsystem has multiple Custodians. Select the Engineer ID from the imported inventory.'
      : 'The selected Custodian is not mapped to this System and Subsystem.', 409);
  }
  return { system: system.name, subsystem: subsystem.name, custodian };
}

async function normalizeLines(inputLines, section) {
  if (!Array.isArray(inputLines)) throw httpError('Request items must be provided as a list.', 400);
  const itemIds = [...new Set(inputLines.map((line) => line.itemId))];
  const items = await Item.find({ _id: { $in: itemIds }, isActive: true })
    .select('itemCode description unitOfMeasure itemType thresholdLevel');
  const itemById = new Map(items.map((item) => [item._id.toString(), item]));
  const lines = inputLines.map((line) => {
    const item = itemById.get(line.itemId);
    if (!item) throw httpError('Select an active item from the configured item records.', 400);
    if (item.itemType !== 'Consumable') throw httpError('Asset records must use Equipment Issue, not Item Request.', 400);
    const quantity = Number(line.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) throw httpError('Requested item quantity must be greater than zero.', 400);
    return {
      item: item._id,
      itemCode: item.itemCode,
      itemDescription: item.description,
      thresholdLevel: item.thresholdLevel,
      stockLevel: 0,
      reservedStock: 0,
      unitOfMeasure: item.unitOfMeasure,
      quantity,
      need: line.need,
      itemType: item.itemType,
      remarks: (line.remarks || '').trim(),
    };
  });
  const snapshots = await ensureAvailableStock(lines, undefined, section);
  return lines.map((line) => {
    const snapshot = snapshots.get(line.item.toString());
    return { ...line, stockLevel: snapshot.availableStock, reservedStock: snapshot.reservedStock };
  });
}

async function normalizeRequest(body, actor) {
  const requestedBy = await validateUsers(body.requestedById, actor);
  const destination = await resolveRequestCustodian(body.system, body.subsystem, body.custodianId);
  return {
    requestDate: body.requestDate,
    requestedBy: body.requestedById,
    section: requestedBy.section,
    system: destination.system,
    subsystem: destination.subsystem,
    approvedBy: destination.custodian._id,
    purpose: body.purpose.trim(),
    remarks: (body.remarks || '').trim(),
    items: await normalizeLines(body.items || [], requestedBy.section),
  };
}

export async function getItemIssueOptions(actor) {
  const userFilter = ['Administrative', 'Read-only/Auditor'].includes(actor.role)
    ? { isActive: true }
    : { isActive: true, section: actor.section };
  const [users, items, destinationRows] = await Promise.all([
    User.find(userFilter).select('userId name').sort({ name: 1 }).lean(),
    Item.find({ isActive: true, itemType: 'Consumable' })
      .select('itemCode description unitOfMeasure itemType thresholdLevel')
      .sort({ itemCode: 1 })
      .lean(),
    InventoryItem.aggregate([
      {
        $match: {
          section: 'Control System',
          importId: { $exists: true },
          custodianUser: { $type: 'objectId' },
        },
      },
      {
        $group: {
          _id: { system: '$system', subsystem: '$subsystem' },
          custodianIds: { $addToSet: '$custodianUser' },
        },
      },
      { $sort: { '_id.system': 1, '_id.subsystem': 1 } },
    ]),
  ]);
  const custodianIds = [...new Set(destinationRows.flatMap(({ custodianIds: ids }) => ids.map(String)))];
  const custodianUsers = await User.find({
    _id: { $in: custodianIds },
    role: ROLES.ENGINEER,
    isActive: true,
  }).select('_id userId name').sort({ name: 1 }).lean();
  const custodianById = new Map(custodianUsers.map((custodian) => [custodian._id.toString(), custodian]));
  const destinations = destinationRows.map(({ _id, custodianIds: ids }) => ({
    system: _id.system,
    subsystem: _id.subsystem || '',
    custodians: ids
      .map((id) => custodianById.get(id.toString()))
      .filter(Boolean)
      .map(({ _id: id, userId, name }) => ({ id, userId, name })),
  })).filter(({ custodians }) => custodians.length);
  const snapshots = await getStockSnapshots(
    items.map((item) => item._id),
    undefined,
    ['Administrative', 'Read-only/Auditor'].includes(actor.role) ? undefined : actor.section,
  );
  return {
    users,
    destinations,
    items: items.map((item) => ({
      ...item,
      stockLevel: snapshots.get(item._id.toString()).availableStock,
      reservedStock: snapshots.get(item._id.toString()).reservedStock,
    })),
  };
}

export async function listItemIssueRequests(search = '', actor) {
  if (typeof search !== 'string' || search.length > 200) throw httpError('Search text must be 200 characters or fewer.', 400);
  const query = {};
  if (search.trim()) {
    const expression = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [
      { requestId: expression },
      { purpose: expression },
      { system: expression },
      { subsystem: expression },
      { 'items.itemCode': expression },
      { 'items.itemDescription': expression },
    ];
  }
  const sectionFilter = await getSectionRecordFilter(actor);
  if (sectionFilter.createdBy) {
    const conditions = [];
    if (Object.keys(query).length) conditions.push(query);
    conditions.push({
      $or: [
        { createdBy: sectionFilter.createdBy },
        { approvedBy: actor._id },
      ],
    });
    return requestQuery(ItemIssueRequest.find({ $and: conditions }).sort({ createdAt: -1 })).lean();
  }
  return requestQuery(ItemIssueRequest.find(query).sort({ createdAt: -1 })).lean();
}

export async function getItemIssueRequest(id, actor) {
  const request = await requestQuery(ItemIssueRequest.findById(id)).lean();
  if (!request) throw httpError('Item request not found.', 404);
  if (actor
    && !['Administrative', 'Read-only/Auditor'].includes(actor.role)
    && (request.approvedBy?._id?.toString() || request.approvedBy?.toString()) !== actor._id.toString()) {
    await assertRecordInSection(request, actor, 'Item request');
  }
  return request;
}

export async function createItemIssueRequest(body, actor) {
  const normalized = await normalizeRequest(body, actor);
  const sequence = await reserveSequenceRange('item-issue-request');
  const request = await ItemIssueRequest.create({
    ...normalized,
    requestId: `IREQ-${String(sequence).padStart(8, '0')}`,
    createdBy: actor._id,
    updatedBy: actor._id,
  });
  return getItemIssueRequest(request._id);
}

export async function updateItemIssueRequest(id, body, actor) {
  const request = await ItemIssueRequest.findById(id);
  if (!request) throw httpError('Item request not found.', 404);
  assertRecordOwnerOrAdministrator(request, actor._id, actor.role, 'item request');
  if (!['Draft', 'Returned for Correction'].includes(request.status)) {
    throw httpError('Only draft or returned item requests can be updated.', 409);
  }
  Object.assign(request, await normalizeRequest(body, actor), { updatedBy: actor._id });
  await request.save();
  return getItemIssueRequest(request._id);
}

export function submitItemIssueRequest(id, userId, role) {
  return submitIssue(ItemIssueRequest, 'ItemIssueRequest', id, userId, role);
}

export function decideItemIssueRequest(id, userId, decision, comments) {
  return decideIssue(ItemIssueRequest, 'ItemIssueRequest', id, userId, decision, comments);
}

export function returnItemIssueRequest(id, userId, comments) {
  return decideIssue(ItemIssueRequest, 'ItemIssueRequest', id, userId, 'returned', comments);
}

export async function postItemIssueRequest(id, userId) {
  await postIssue(ItemIssueRequest, 'ItemIssueRequest', id, userId, async (request, actor, session, section) => {
    const items = await Item.find({
      _id: { $in: request.items.map((line) => line.item) },
      isActive: true,
      itemType: 'Consumable',
    }).session(session);
    const itemById = new Map(items.map((item) => [item._id.toString(), item]));
    for (const line of request.items) {
      const item = itemById.get(line.item.toString());
      if (!item) throw httpError('An item in this request is no longer an active consumable.', 409);
      await consumeAvailableStock({
        session,
        item,
        quantity: line.quantity,
        userId: actor,
        sourceField: 'sourceIssueRequest',
        sourceId: request._id,
        section,
      });
    }
  });
}
