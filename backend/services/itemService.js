import InventoryItem from '../models/InventoryItem.js';
import Item from '../models/Item.js';

function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

export async function searchItems(query) {
  if (typeof query !== 'string' || query.trim().length > 100) {
    throw httpError('Item search text must be 100 characters or fewer.', 400);
  }
  if (!query.trim()) return { items: [], hasMore: false };
  const expression = new RegExp(query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const results = await Item.find({
    isActive: true,
    $or: [{ itemCode: expression }, { description: expression }],
  })
    .select('itemCode description unitOfMeasure itemType thresholdLevel mainCategory subcategory')
    .sort({ itemCode: 1 })
    .limit(101)
    .lean();
  return { items: results.slice(0, 100), hasMore: results.length > 100 };
}

export async function getItemDetails(id) {
  const item = await Item.findOne({ _id: id, isActive: true })
    .select('itemCode description unitOfMeasure itemType thresholdLevel mainCategory subcategory')
    .populate('mainCategory', 'categoryCode name')
    .populate('subcategory', 'subcategoryCode name mainCategory')
    .lean();
  if (!item) throw httpError('Item record not found.', 404);

  const [stock] = await InventoryItem.aggregate([
    {
      $match: {
        masterItem: item._id,
        classification: 'spare_consumable',
        approvalStatus: 'approved',
      },
    },
    {
      $group: {
        _id: null,
        availableStock: { $sum: '$availableQuantity' },
        reservedStock: { $sum: '$reservedQuantity' },
      },
    },
  ]);
  return {
    ...item,
    availableStock: stock?.availableStock || 0,
    reservedStock: stock?.reservedStock || 0,
  };
}
