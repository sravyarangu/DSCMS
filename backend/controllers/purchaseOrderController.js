import {
  createPurchaseOrder,
  deletePurchaseOrder,
  getPurchaseOrderAttachment,
  getPurchaseOrderById,
  getPurchaseOrderOptions,
  listPurchaseOrders,
  updatePurchaseOrder,
} from '../services/purchaseOrderService.js';

export async function options(request, response) {
  const data = await getPurchaseOrderOptions();
  return response.json({ success: true, data });
}

export async function list(request, response) {
  const purchaseOrders = await listPurchaseOrders(request.query.q || '');
  return response.json({ success: true, data: { purchaseOrders } });
}

export async function getById(request, response) {
  const purchaseOrder = await getPurchaseOrderById(request.params.id);
  return response.json({ success: true, data: { purchaseOrder } });
}

export async function create(request, response) {
  const purchaseOrder = await createPurchaseOrder(request.body, request.user._id, request.file);
  return response.status(201).json({ success: true, data: { purchaseOrder } });
}

export async function update(request, response) {
  const purchaseOrder = await updatePurchaseOrder(request.params.id, request.body, request.user._id, request.user.role, request.file);
  return response.json({ success: true, data: { purchaseOrder } });
}

export async function remove(request, response) {
  await deletePurchaseOrder(request.params.id);
  return response.json({ success: true, message: 'Purchase order deleted.' });
}

export async function attachment(request, response) {
  const file = await getPurchaseOrderAttachment(request.params.id);
  const fallbackName = file.filename.replace(/[^\x20-\x7E]|["\\;]/g, '_');
  const encodedName = encodeURIComponent(file.filename).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  const disposition = request.query.download === 'true' ? 'attachment' : 'inline';
  response.set({
    'Content-Type': file.mimeType,
    'Content-Length': file.data.length,
    'Content-Disposition': `${disposition}; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  });
  return response.send(file.data);
}
