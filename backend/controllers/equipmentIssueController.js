import {
  createEquipmentIssue,
  decideEquipmentIssue,
  getEquipmentIssue,
  getEquipmentIssueOptions,
  listEquipmentIssues,
  postEquipmentIssue,
  returnEquipmentIssue,
  submitEquipmentIssue,
  updateEquipmentIssue,
} from '../services/equipmentIssueService.js';

export async function options(request, response) {
  const data = await getEquipmentIssueOptions(request.user);
  return response.json({ success: true, data });
}

export async function list(request, response) {
  const requests = await listEquipmentIssues(request.query.q || '', request.user);
  return response.json({ success: true, data: { requests } });
}

export async function getById(request, response) {
  const issue = await getEquipmentIssue(request.params.id, request.user);
  return response.json({ success: true, data: { issue } });
}

export async function create(request, response) {
  const issue = await createEquipmentIssue(request.body, request.user);
  return response.status(201).json({ success: true, data: { issue } });
}

export async function update(request, response) {
  const issue = await updateEquipmentIssue(request.params.id, request.body, request.user);
  return response.json({ success: true, data: { issue } });
}

export async function submit(request, response) {
  await submitEquipmentIssue(request.params.id, request.user._id, request.user.role);
  return response.json({ success: true, message: 'Equipment issue request submitted for approval.' });
}

export async function approve(request, response) {
  await decideEquipmentIssue(request.params.id, request.user._id, 'approved', request.body.comments || '');
  return response.json({ success: true, message: 'Equipment issue request approved.' });
}

export async function reject(request, response) {
  await decideEquipmentIssue(request.params.id, request.user._id, 'rejected', request.body.comments || '');
  return response.json({ success: true, message: 'Equipment issue request rejected.' });
}

export async function returnForCorrection(request, response) {
  await returnEquipmentIssue(request.params.id, request.user._id, request.body.comments || '');
  return response.json({ success: true, message: 'Equipment issue request returned for correction.' });
}

export async function post(request, response) {
  await postEquipmentIssue(request.params.id, request.user._id);
  return response.json({ success: true, message: 'Authorized equipment issue posted.' });
}
