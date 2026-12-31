import AuditLog from '../models/AuditLog.js';
import Area from '../models/Area.js';
import ConsumableIssue from '../models/ConsumableIssue.js';
import Currency from '../models/Currency.js';
import Equipment from '../models/Equipment.js';
import EquipmentIssue from '../models/EquipmentIssue.js';
import InventoryItem from '../models/InventoryItem.js';
import InventoryImport from '../models/InventoryImport.js';
import HealthCondition from '../models/HealthCondition.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import SystemMaster from '../models/SystemMaster.js';
import Item from '../models/Item.js';
import ItemCategory from '../models/ItemCategory.js';
import ItemIssueRequest from '../models/ItemIssueRequest.js';
import ItemSubcategory from '../models/ItemSubcategory.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import Receipt from '../models/Receipt.js';
import StorageLocation from '../models/StorageLocation.js';
import Role from '../models/Role.js';
import User from '../models/User.js';

const AUDITED_MODELS = {
  'generic-master': null,
  consumableIssue: ConsumableIssue,
  'currency-master': Currency,
  equipment: Equipment,
  equipmentIssue: EquipmentIssue,
  inventory: InventoryItem,
  controlSystemInventory: InventoryImport,
  'system-master': SystemMaster,
  'subsystem-master': SubsystemMaster,
  'health-condition-master': HealthCondition,
  item: Item,
  itemRequest: ItemIssueRequest,
  purchaseOrder: PurchaseOrder,
  receipt: Receipt,
  'access-control': User,
};
const GENERIC_MODELS = { 'main-categories': ItemCategory, subcategories: ItemSubcategory, items: Item, areas: Area, systems: SystemMaster, locations: StorageLocation };

function safeValues(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value ?? null;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !/(password|token|secret|credential)/i.test(key))
      .map(([key, entry]) => [key, entry && typeof entry === 'object' && !Array.isArray(entry) ? safeValues(entry) : entry]),
  );
}

function actionFromRequest(request) {
  const action = request.path.match(/\/(submit|approve|reject|return|post|reverse)(?:\/|$)/)?.[1];
  if (action) return action;
  return ({ POST: 'create', PUT: 'modify', PATCH: 'modify', DELETE: 'delete' })[request.method];
}

function recordIdFromResponse(body) {
  const values = Object.values(body?.data || {});
  const record = values.find((value) => value && typeof value === 'object' && !Array.isArray(value));
  return String(record?._id || record?.id || '');
}

export async function writeAuditLog({ user, action, module, recordId = '', previousValues = null, updatedValues = null, status, remarks = '', session }) {
  const entry = {
    userId: user?._id,
    userIdentifier: user?.userId || '',
    userName: user?.name || 'Unknown',
    role: user?.role || 'Unknown',
    action,
    module,
    recordId,
    previousValues,
    updatedValues: safeValues(updatedValues),
    status,
    remarks,
  };
  if (session) {
    const [auditRecord] = await AuditLog.create([entry], { session });
    return auditRecord;
  }
  return AuditLog.create(entry);
}

export function auditRequest(module) {
  return async function auditRequestMiddleware(request, response, next) {
    const action = actionFromRequest(request);
    if (!action) return next();

    let previousValues = null;
    const recordId = request.path.match(/\/([a-f\d]{24})(?:\/|$)/i)?.[1];
    const auditedModel = module === 'generic-master' ? GENERIC_MODELS[request.params?.type] : AUDITED_MODELS[module];
    if (['PUT', 'PATCH', 'DELETE'].includes(request.method) && recordId && auditedModel) {
      try {
        previousValues = await auditedModel.findById(recordId).select('-attachment.data -itemImage.data -passwordHash').lean();
      } catch (error) {
        return next(error);
      }
    }
    if (['PUT', 'PATCH'].includes(request.method) && module === 'access-control') {
      const roleName = request.path.match(/\/roles\/([^/]+)$/)?.[1];
      if (roleName) {
        try {
          previousValues = await Role.findOne({ name: decodeURIComponent(roleName) }).lean();
        } catch (error) {
          return next(error);
        }
      }
    }

    const sendJson = response.json.bind(response);
    response.json = (body) => {
      const status = response.statusCode >= 400 ? 'Denied/Failed' : (body?.data?.status || 'Success');
      const remarks = body?.message || request.body?.comments || '';
      void writeAuditLog({
        user: request.user,
        action: response.statusCode >= 400 ? `denied:${action}` : action,
        module,
        recordId: request.params?.id || recordId || recordIdFromResponse(body),
        previousValues: response.statusCode >= 400 ? null : previousValues,
        updatedValues: response.statusCode >= 400 ? null : request.body,
        status,
        remarks,
      }).catch((error) => console.error('Audit log write failed:', error));
      return sendJson(body);
    };
    next();
  };
}
