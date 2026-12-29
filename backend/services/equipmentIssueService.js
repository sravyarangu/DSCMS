import Equipment from '../models/Equipment.js';
import EquipmentIssue from '../models/EquipmentIssue.js';
import User from '../models/User.js';
import { reserveSequenceRange } from './counterService.js';
import { decideIssue, postIssue, submitIssue } from './issueWorkflowService.js';
import {
  assertRecordInSection,
  assertRecordOwnerOrAdministrator,
  getSectionRecordFilter,
} from '../utils/recordAuthorization.js';
import StorageLocation from '../models/StorageLocation.js';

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
    .populate('createdBy', 'userId name')
    .populate('submittedBy', 'userId name')
    .populate('postedBy', 'userId name')
    .populate('equipment.equipment', 'equipmentId itemCode serialNumber status item storageLocation')
    .populate('equipment.equipment.item', 'description')
    .populate('equipment.equipment.storageLocation', 'name');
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
}

async function normalizeIssue(body, actor) {
  await validateUsers(body.requestedById, body.approvedById, actor);
  if (!Array.isArray(body.equipmentIds)) throw httpError('Equipment selections must be provided as a list.', 400);
  const ids = [...new Set(body.equipmentIds)];
  const equipmentRecords = await Equipment.find({ _id: { $in: ids }, status: 'Available' })
    .select('equipmentId itemCode serialNumber storageLocation')
    .populate('storageLocation', 'section');
  if (equipmentRecords.length !== ids.length) {
    throw httpError('Select equipment records that are currently available for issue.', 409);
  }
  if (actor.role !== 'Administrative' && equipmentRecords.some((record) => record.storageLocation?.section !== actor.section)) {
    throw httpError('Equipment must belong to your section.', 403);
  }
  return {
    requestDate: body.requestDate,
    requestedBy: body.requestedById,
    approvedBy: body.approvedById,
    purpose: body.purpose.trim(),
    remarks: (body.remarks || '').trim(),
    equipment: equipmentRecords.map((record) => ({
      equipment: record._id,
      equipmentId: record.equipmentId,
      itemCode: record.itemCode,
      serialNumber: record.serialNumber || '',
    })),
  };
}

export async function getEquipmentIssueOptions(actor) {
  const userFilter = ['Administrative', 'Read-only/Auditor'].includes(actor.role)
    ? { isActive: true }
    : { isActive: true, section: actor.section };
  const locationIds = await StorageLocation.find(
    ['Administrative', 'Read-only/Auditor'].includes(actor.role)
      ? { isActive: true }
      : { isActive: true, section: actor.section },
  ).distinct('_id');
  const [users, approvers, equipment] = await Promise.all([
    User.find(userFilter).select('userId name').sort({ name: 1 }).lean(),
    User.find({ isActive: true, role: 'Administrative' }).select('userId name role').sort({ name: 1 }).lean(),
    Equipment.find({ status: 'Available', storageLocation: { $in: locationIds } })
      .select('equipmentId itemCode serialNumber make model item storageLocation')
      .populate('item', 'description')
      .populate('storageLocation', 'name section')
      .sort({ equipmentId: 1 })
      .lean(),
  ]);
  return { users, approvers, equipment };
}

export async function listEquipmentIssues(search = '', actor) {
  if (typeof search !== 'string' || search.length > 200) throw httpError('Search text must be 200 characters or fewer.', 400);
  const query = {};
  if (search.trim()) {
    const expression = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [
      { requestId: expression },
      { purpose: expression },
      { 'equipment.equipmentId': expression },
      { 'equipment.itemCode': expression },
      { 'equipment.serialNumber': expression },
    ];
  }
  Object.assign(query, await getSectionRecordFilter(actor));
  return issueQuery(EquipmentIssue.find(query).sort({ createdAt: -1 })).lean();
}

export async function getEquipmentIssue(id, actor) {
  const issue = await issueQuery(EquipmentIssue.findById(id)).lean();
  if (!issue) throw httpError('Equipment issue request not found.', 404);
  if (actor) await assertRecordInSection(issue, actor, 'Equipment issue');
  return issue;
}

export async function createEquipmentIssue(body, actor) {
  const normalized = await normalizeIssue(body, actor);
  const sequence = await reserveSequenceRange('equipment-issue');
  const issue = await EquipmentIssue.create({
    ...normalized,
    requestId: `EIQ-${String(sequence).padStart(8, '0')}`,
    createdBy: actor._id,
    updatedBy: actor._id,
  });
  return getEquipmentIssue(issue._id);
}

export async function updateEquipmentIssue(id, body, actor) {
  const issue = await EquipmentIssue.findById(id);
  if (!issue) throw httpError('Equipment issue request not found.', 404);
  assertRecordOwnerOrAdministrator(issue, actor._id, actor.role, 'equipment issue request');
  if (!['Draft', 'Returned for Correction'].includes(issue.status)) {
    throw httpError('Only draft or returned equipment issue requests can be updated.', 409);
  }
  Object.assign(issue, await normalizeIssue(body, actor), { updatedBy: actor._id });
  await issue.save();
  return getEquipmentIssue(issue._id);
}

export function submitEquipmentIssue(id, userId, role) {
  return submitIssue(EquipmentIssue, 'EquipmentIssue', id, userId, role);
}

export function decideEquipmentIssue(id, userId, decision, comments) {
  return decideIssue(EquipmentIssue, 'EquipmentIssue', id, userId, decision, comments);
}

export function returnEquipmentIssue(id, userId, comments) {
  return decideIssue(EquipmentIssue, 'EquipmentIssue', id, userId, 'returned', comments);
}

export async function postEquipmentIssue(id, userId) {
  await postIssue(EquipmentIssue, 'EquipmentIssue', id, userId, async (issue, actor, session) => {
    for (const line of issue.equipment) {
      const result = await Equipment.updateOne(
        { _id: line.equipment, status: 'Available' },
        { $set: { status: 'Issued', currentEquipmentIssue: issue._id } },
        { session },
      );
      if (result.modifiedCount !== 1) {
        throw httpError(`Equipment ${line.equipmentId} is no longer available for issue.`, 409);
      }
    }
  });
}
