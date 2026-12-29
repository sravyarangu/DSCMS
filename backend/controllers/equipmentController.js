import {
  createEquipment,
  getEquipmentById,
  getEquipmentOptions,
  listEquipment,
  updateEquipment,
} from '../services/equipmentService.js';

export async function options(request, response) {
  const data = await getEquipmentOptions(request.user);
  return response.json({ success: true, data });
}

export async function list(request, response) {
  const equipment = await listEquipment(request.query.q || '', request.user);
  return response.json({ success: true, data: { equipment } });
}

export async function getById(request, response) {
  const equipment = await getEquipmentById(request.params.id, request.user);
  return response.json({ success: true, data: { equipment } });
}

export async function create(request, response) {
  const equipment = await createEquipment(request.body, request.user);
  return response.status(201).json({ success: true, data: { equipment } });
}

export async function update(request, response) {
  const equipment = await updateEquipment(request.params.id, request.body, request.user);
  return response.json({ success: true, data: { equipment } });
}
