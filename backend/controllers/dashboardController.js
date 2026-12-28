import {
  getDashboardSummary,
  getInventoryDistribution,
  getRecentTransactions,
  getSectionDistribution,
} from '../services/dashboardService.js';
import { INVENTORY_SECTIONS } from '../models/InventoryItem.js';

export async function summary(request, response) {
  const data = await getDashboardSummary();
  return response.json({ success: true, data });
}

export async function inventoryDistribution(request, response) {
  const data = await getInventoryDistribution();
  return response.json({ success: true, data });
}

export async function sectionDistribution(request, response) {
  const section = request.query.section;
  if (section && !INVENTORY_SECTIONS.includes(section)) {
    return response.status(400).json({ success: false, message: 'Unknown inventory section.' });
  }
  const data = await getSectionDistribution(section);
  return response.json({ success: true, data });
}

export async function recentTransactions(request, response) {
  const transactions = await getRecentTransactions();
  return response.json({ success: true, data: { transactions } });
}
