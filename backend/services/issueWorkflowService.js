import Approval from '../models/Approval.js';
import User from '../models/User.js';
import { ensureAvailableStock } from './stockService.js';
import { runMongoTransaction } from '../utils/runMongoTransaction.js';
import { assertRecordOwnerOrAdministrator } from '../utils/recordAuthorization.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function issueLines(issue, module) {
  if (module === 'ItemIssueRequest') return issue.items;
  if (module === 'EquipmentIssue') return issue.equipment;
  if (module === 'ConsumableIssue') {
    return [{ item: issue.item, itemCode: issue.itemCode, quantity: issue.quantity }];
  }
  throw new TypeError('Unsupported issue workflow.');
}

function hasIssueLines(issue, module) {
  return issueLines(issue, module).length > 0;
}

function stockLines(issue, module) {
  if (module === 'ItemIssueRequest') return issue.items;
  if (module === 'ConsumableIssue') return issueLines(issue, module);
  return [];
}

async function requestSection(issue) {
  if (issue.section) return issue.section;
  const requester = await User.findById(issue.requestedBy).select('section').lean();
  return requester?.section || '';
}

export async function submitIssue(Model, module, id, userId, role) {
  await runMongoTransaction(async (session) => {
    const issue = await Model.findById(id).session(session);
    if (!issue) throw httpError('Issue request not found.', 404);
    assertRecordOwnerOrAdministrator(issue, userId, role, 'issue request');
    if (!['Draft', 'Returned for Correction'].includes(issue.status)) {
      throw httpError('Only draft or returned requests can be submitted.', 409);
    }
    if (module === 'ItemIssueRequest' && issue.approvedBy?.toString() === userId.toString()) {
      throw httpError('The assigned Custodian cannot submit and approve the same request.', 403);
    }
    if (!hasIssueLines(issue, module)) throw httpError('Add at least one request line before submission.', 400);
    const lines = stockLines(issue, module);
    if (lines.length) await ensureAvailableStock(lines, session, await requestSection(issue));
    issue.status = 'Pending Approval';
    issue.submittedBy = userId;
    issue.submittedAt = new Date();
    issue.approvedAt = undefined;
    issue.approvalRemarks = '';
    issue.updatedBy = userId;
    await issue.save({ session });
    await Approval.create([{ module, reference: issue._id, action: 'submitted', actor: userId }], { session });
  });
}

export async function decideIssue(Model, module, id, userId, decision, comments = '') {
  await runMongoTransaction(async (session) => {
    const issue = await Model.findById(id).session(session);
    if (!issue) throw httpError('Issue request not found.', 404);
    if (issue.status !== 'Pending Approval') throw httpError('Only pending requests can be decided.', 409);
    if (issue.submittedBy?.toString() === userId.toString()) {
      throw httpError('The request submitter cannot approve or reject the same request.', 403);
    }
    if (module === 'ItemIssueRequest' && issue.approvedBy?.toString() !== userId.toString()) {
      throw httpError('Only the Custodian assigned from the imported inventory can decide this request.', 403);
    }
    if (issue.approvedBy && issue.approvedBy.toString() !== userId.toString()) {
      throw httpError('This request is assigned to a different approver.', 403);
    }
    if (decision === 'approved') {
      const lines = stockLines(issue, module);
      if (lines.length) await ensureAvailableStock(lines, session, await requestSection(issue));
    }
    if (!['approved', 'rejected', 'returned'].includes(decision)) {
      throw new TypeError('Unsupported issue decision.');
    }
    issue.status = decision === 'approved' ? 'Approved'
      : decision === 'rejected' ? 'Rejected' : 'Returned for Correction';
    issue.approvedBy = userId;
    issue.approvedAt = new Date();
    issue.approvalRemarks = comments.trim();
    issue.updatedBy = userId;
    await issue.save({ session });
    await Approval.create([{ module, reference: issue._id, action: decision, actor: userId, comments: comments.trim() }], { session });
  });
}

export async function postIssue(Model, module, id, userId, postApprovedIssue) {
  await runMongoTransaction(async (session) => {
    const issue = await Model.findById(id).session(session);
    if (!issue) throw httpError('Issue request not found.', 404);
    if (issue.status !== 'Approved') throw httpError('Only approved requests can be posted.', 409);
    if (issue.submittedBy?.toString() === userId.toString()) {
      throw httpError('The request submitter cannot post the same request.', 403);
    }
    if (issue.approvedBy?.toString() === userId.toString()) {
      throw httpError('The approver cannot post the same request.', 403);
    }
    await postApprovedIssue(issue, userId, session, await requestSection(issue));
    issue.status = 'Posted';
    issue.postedBy = userId;
    issue.postedAt = new Date();
    issue.updatedBy = userId;
    await issue.save({ session });
    await Approval.create([{ module, reference: issue._id, action: 'posted', actor: userId }], { session });
  });
}
