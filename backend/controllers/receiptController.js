import {
  approveReceipt,
  createReceipt,
  getReceiptById,
  getReceiptOptions,
  listReceipts,
  postReceipt,
  rejectReceipt,
  returnReceipt,
  submitReceipt,
  updateReceipt,
} from '../services/receiptService.js';

export async function options(request, response) {
  const data = await getReceiptOptions(request.user);
  return response.json({ success: true, data });
}

export async function list(request, response) {
  const receipts = await listReceipts(request.query.q || '', request.user);
  return response.json({ success: true, data: { receipts } });
}

export async function getById(request, response) {
  const receipt = await getReceiptById(request.params.id, request.user);
  return response.json({ success: true, data: { receipt } });
}

export async function create(request, response) {
  const receipt = await createReceipt(request.body, request.user);
  return response.status(201).json({ success: true, data: { receipt } });
}

export async function update(request, response) {
  const receipt = await updateReceipt(request.params.id, request.body, request.user);
  return response.json({ success: true, data: { receipt } });
}

export async function submit(request, response) {
  const receipt = await submitReceipt(request.params.id, request.user._id, request.user.role);
  return response.json({ success: true, data: { receipt } });
}

export async function approve(request, response) {
  const receipt = await approveReceipt(request.params.id, request.user._id, request.body.comments || '');
  return response.json({ success: true, data: { receipt } });
}

export async function reject(request, response) {
  const receipt = await rejectReceipt(request.params.id, request.user._id, request.body.comments || '');
  return response.json({ success: true, data: { receipt } });
}

export async function returnForCorrection(request, response) {
  const receipt = await returnReceipt(request.params.id, request.user._id, request.body.comments || '');
  return response.json({ success: true, data: { receipt } });
}

export async function post(request, response) {
  const receipt = await postReceipt(request.params.id, request.user._id);
  return response.json({ success: true, data: { receipt } });
}
