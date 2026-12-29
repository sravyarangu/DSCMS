import {
  createItemIssueRequest,
  decideItemIssueRequest,
  getItemIssueOptions,
  getItemIssueRequest,
  listItemIssueRequests,
  postItemIssueRequest,
  returnItemIssueRequest,
  submitItemIssueRequest,
  updateItemIssueRequest,
} from '../services/itemIssueRequestService.js';

export async function options(request, response) {
  const data = await getItemIssueOptions(request.user);
  return response.json({ success: true, data });
}

export async function list(request, response) {
  const requests = await listItemIssueRequests(request.query.q || '', request.user);
  return response.json({ success: true, data: { requests } });
}

export async function getById(request, response) {
  const issueRequest = await getItemIssueRequest(request.params.id, request.user);
  return response.json({ success: true, data: { issueRequest } });
}

export async function create(request, response) {
  const issueRequest = await createItemIssueRequest(request.body, request.user);
  return response.status(201).json({ success: true, data: { issueRequest } });
}

export async function update(request, response) {
  const issueRequest = await updateItemIssueRequest(request.params.id, request.body, request.user);
  return response.json({ success: true, data: { issueRequest } });
}

export async function submit(request, response) {
  await submitItemIssueRequest(request.params.id, request.user._id, request.user.role);
  return response.json({ success: true, message: 'Item request submitted for approval.' });
}

export async function approve(request, response) {
  await decideItemIssueRequest(request.params.id, request.user._id, 'approved', request.body.comments || '');
  return response.json({ success: true, message: 'Item request approved.' });
}

export async function reject(request, response) {
  await decideItemIssueRequest(request.params.id, request.user._id, 'rejected', request.body.comments || '');
  return response.json({ success: true, message: 'Item request rejected.' });
}

export async function returnForCorrection(request, response) {
  await returnItemIssueRequest(request.params.id, request.user._id, request.body.comments || '');
  return response.json({ success: true, message: 'Item request returned for correction.' });
}

export async function post(request, response) {
  await postItemIssueRequest(request.params.id, request.user._id);
  return response.json({ success: true, message: 'Authorized item issue posted.' });
}
