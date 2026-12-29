import {
  createConsumableIssue,
  decideConsumableIssue,
  getConsumableIssue,
  getConsumableIssueOptions,
  listConsumableIssues,
  postConsumableIssue,
  returnConsumableIssue,
  submitConsumableIssue,
  updateConsumableIssue,
} from '../services/consumableIssueService.js';

export async function options(request, response) {
  const data = await getConsumableIssueOptions(request.user);
  return response.json({ success: true, data });
}

export async function list(request, response) {
  const issues = await listConsumableIssues(request.query.q || '', request.user);
  return response.json({ success: true, data: { issues } });
}

export async function getById(request, response) {
  const issue = await getConsumableIssue(request.params.id, request.user);
  return response.json({ success: true, data: { issue } });
}

export async function create(request, response) {
  const issue = await createConsumableIssue(request.body, request.user);
  return response.status(201).json({ success: true, data: { issue } });
}

export async function update(request, response) {
  const issue = await updateConsumableIssue(request.params.id, request.body, request.user);
  return response.json({ success: true, data: { issue } });
}

export async function submit(request, response) {
  await submitConsumableIssue(request.params.id, request.user._id, request.user.role);
  return response.json({ success: true, message: 'Consumable issue request submitted for approval.' });
}

export async function approve(request, response) {
  await decideConsumableIssue(request.params.id, request.user._id, 'approved', request.body.comments || '');
  return response.json({ success: true, message: 'Consumable issue request approved.' });
}

export async function reject(request, response) {
  await decideConsumableIssue(request.params.id, request.user._id, 'rejected', request.body.comments || '');
  return response.json({ success: true, message: 'Consumable issue request rejected.' });
}

export async function returnForCorrection(request, response) {
  await returnConsumableIssue(request.params.id, request.user._id, request.body.comments || '');
  return response.json({ success: true, message: 'Consumable issue request returned for correction.' });
}

export async function post(request, response) {
  await postConsumableIssue(request.params.id, request.user._id);
  return response.json({ success: true, message: 'Authorized consumable issue posted.' });
}
