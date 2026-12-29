import ConsumableIssue from '../models/ConsumableIssue.js';
import Item from '../models/Item.js';
import User from '../models/User.js';
import { reserveSequenceRange } from './counterService.js';
import { decideIssue, postIssue, submitIssue } from './issueWorkflowService.js';
import { consumeAvailableStock, ensureAvailableStock, getStockSnapshots } from './stockService.js';
import {
  assertRecordInSection,
  assertRecordOwnerOrAdministrator,
  getSectionRecordFilter,
} from '../utils/recordAuthorization.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function issueQuery(query) {
  return query
    .populate('requestedBy', 'userId name')
    .populate('approvedBy', 'userId name role')
    .populate('submittedBy', 'userId name')
    .populate('postedBy', 'userId name')
    .populate('createdBy', 'userId name')
    .populate('item', 'itemCode description unitOfMeasure itemType');
}

async function validateUsers(requestedById, approvedById, actor) {
  const [requester, approver] = await Promise.all([
    User.findOne({ _id: requestedById, isActive: true }).select('_id section'),
    User.findOne({ _id: approvedById, isActive: true, role: 'Administrative' }).select('_id'),
  ]);
  if (!requester) throw httpError('Select an active requesting user.', 400);
  if (!approver) throw httpError('Select an active authorized approver.', 400);
  if (actor.role !== 'Administrative' && requester.section !== actor.section) {
    throw httpError('Requesters must belong to your section.', 403);
  }
  return requester;
}

async function normalizeIssue(body, actor) {
  const requester = await validateUsers(body.requestedById, body.approvedById, actor);
  const item = await Item.findOne({ _id: body.itemId, isActive: true, itemType: 'Consumable' })
    .select('itemCode description unitOfMeasure itemType');
  if (!item) throw httpError('Select an active consumable item.', 400);
  const quantity = Number(body.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) throw httpError('Issue quantity must be greater than zero.', 400);
  const line = { item: item._id, itemCode: item.itemCode, quantity };
  const snapshots = await ensureAvailableStock([line], undefined, requester.section);
  const stock = snapshots.get(item._id.toString());
  return {
    requestDate: body.requestDate,
    requestedBy: body.requestedById,
    section: requester.section,
    approvedBy: body.approvedById,
    item: item._id,
    itemCode: item.itemCode,
    itemDescription: item.description,
    unitOfMeasure: item.unitOfMeasure,
    availableStock: stock.availableStock,
    reservedStock: stock.reservedStock,
    quantity,
    purpose: body.purpose.trim(),
    remarks: (body.remarks || '').trim(),
  };
}

export async function getConsumableIssueOptions(actor) {
  const userFilter = ['Administrative', 'Read-only/Auditor'].includes(actor.role)
    ? { isActive: true }
    : { isActive: true, section: actor.section };
  const [users, approvers, items] = await Promise.all([
    User.find(userFilter).select('userId name').sort({ name: 1 }).lean(),
    User.find({ isActive: true, role: 'Administrative' }).select('userId name role').sort({ name: 1 }).lean(),
    Item.find({ isActive: true, itemType: 'Consumable' })
      .select('itemCode description unitOfMeasure thresholdLevel')
      .sort({ itemCode: 1 })
      .lean(),
  ]);
  const snapshots = await getStockSnapshots(
    items.map((item) => item._id),
    undefined,
    ['Administrative', 'Read-only/Auditor'].includes(actor.role) ? undefined : actor.section,
  );
  return {
    users,
    approvers,
    items: items.map((item) => ({ ...item, ...snapshots.get(item._id.toString()) })),
  };
}

export async function listConsumableIssues(search = '', actor) {
  if (typeof search !== 'string' || search.length > 200) throw httpError('Search text must be 200 characters or fewer.', 400);
  const query = {};
  if (search.trim()) {
    const expression = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [
      { requestId: expression },
      { itemCode: expression },
      { itemDescription: expression },
      { purpose: expression },
    ];
  }
  Object.assign(query, await getSectionRecordFilter(actor));
  return issueQuery(ConsumableIssue.find(query).sort({ createdAt: -1 })).lean();
}

export async function getConsumableIssue(id, actor) {
  const issue = await issueQuery(ConsumableIssue.findById(id)).lean();
  if (!issue) throw httpError('Consumable item issue not found.', 404);
  if (actor) await assertRecordInSection(issue, actor, 'Consumable issue');
  return issue;
}

export async function createConsumableIssue(body, actor) {
  const normalized = await normalizeIssue(body, actor);
  const sequence = await reserveSequenceRange('consumable-issue');
  const issue = await ConsumableIssue.create({
    ...normalized,
    requestId: `CIS-${String(sequence).padStart(8, '0')}`,
    createdBy: actor._id,
    updatedBy: actor._id,
  });
  return getConsumableIssue(issue._id);
}

export async function updateConsumableIssue(id, body, actor) {
  const issue = await ConsumableIssue.findById(id);
  if (!issue) throw httpError('Consumable item issue not found.', 404);
  assertRecordOwnerOrAdministrator(issue, actor._id, actor.role, 'consumable issue request');
  if (!['Draft', 'Returned for Correction'].includes(issue.status)) {
    throw httpError('Only draft or returned consumable issue requests can be updated.', 409);
  }
  Object.assign(issue, await normalizeIssue(body, actor), { updatedBy: actor._id });
  await issue.save();
  return getConsumableIssue(issue._id);
}

export function submitConsumableIssue(id, userId, role) {
  return submitIssue(ConsumableIssue, 'ConsumableIssue', id, userId, role);
}

export function decideConsumableIssue(id, userId, decision, comments) {
  return decideIssue(ConsumableIssue, 'ConsumableIssue', id, userId, decision, comments);
}

export function returnConsumableIssue(id, userId, comments) {
  return decideIssue(ConsumableIssue, 'ConsumableIssue', id, userId, 'returned', comments);
}

export async function postConsumableIssue(id, userId) {
  await postIssue(ConsumableIssue, 'ConsumableIssue', id, userId, async (issue, actor, session, section) => {
    const item = await Item.findOne({ _id: issue.item, isActive: true, itemType: 'Consumable' }).session(session);
    if (!item) throw httpError('The selected item is no longer an active consumable.', 409);
    await consumeAvailableStock({
      session,
      item,
      quantity: issue.quantity,
      userId: actor,
      sourceField: 'sourceConsumableIssue',
      sourceId: issue._id,
      section,
    });
  });
}
