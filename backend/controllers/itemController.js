import { getItemDetails, searchItems } from '../services/itemService.js';

export async function help(request, response) {
  const data = await searchItems(request.query.q || '');
  return response.json({ success: true, data });
}

export async function getById(request, response) {
  const item = await getItemDetails(request.params.id);
  return response.json({ success: true, data: { item } });
}
