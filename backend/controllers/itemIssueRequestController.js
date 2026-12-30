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
import { notifyItemRequestDecision, notifyItemRequestSubmitted } from '../services/notificationService.js';

function notificationStatus(result) {
  if (!result.notified) return ' No active recipients were found; notices were not sent.';
  if (result.emailNotConfigured) return ' In-app notice saved; email is not configured.';
  if (result.emailFailed) return ` In-app notice saved; email failed for ${result.emailFailed} recipient(s).`;
  return ' In-app and email notices sent.';
}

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
  const notices = await notifyItemRequestSubmitted(request.params.id);
  return response.json({ success: true, message: `Item request submitted to its Custodian.${notificationStatus(notices)}` });
}

export async function approve(request, response) {
  await decideItemIssueRequest(request.params.id, request.user._id, 'approved', request.body.comments || '');
  const notices = await notifyItemRequestDecision(request.params.id, 'approved');
  return response.json({ success: true, message: `Item request approved.${notificationStatus(notices)}` });
}

export async function reject(request, response) {
  await decideItemIssueRequest(request.params.id, request.user._id, 'rejected', request.body.comments || '');
  const notices = await notifyItemRequestDecision(request.params.id, 'rejected');
  return response.json({ success: true, message: `Item request rejected.${notificationStatus(notices)}` });
}

export async function returnForCorrection(request, response) {
  await returnItemIssueRequest(request.params.id, request.user._id, request.body.comments || '');
  const notices = await notifyItemRequestDecision(request.params.id, 'returned for correction');
  return response.json({ success: true, message: `Item request returned for correction.${notificationStatus(notices)}` });
}

export async function post(request, response) {
  await postItemIssueRequest(request.params.id, request.user._id);
  return response.json({ success: true, message: 'Authorized item issue posted.' });
}
