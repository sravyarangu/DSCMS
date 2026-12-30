import { ROLES } from './roles.js';

const { ADMINISTRATIVE, ENGINEER, SUPERVISOR, AUDITOR } = ROLES;

export const ROLE_PERMISSIONS = Object.freeze({
  [ADMINISTRATIVE]: Object.freeze([
    'home.view', 'dashboard.view', 'reports.view', 'generics.view', 'mis.view', 'password.change',
    'purchaseOrder.view', 'purchaseOrder.create', 'purchaseOrder.edit', 'purchaseOrder.delete',
    'receipt.view', 'receipt.create', 'receipt.edit', 'receipt.submit', 'receipt.approve', 'receipt.reject', 'receipt.return', 'receipt.post',
    'equipment.view', 'equipment.create', 'equipment.edit',
    'item.view',
    'itemRequest.view', 'itemRequest.create', 'itemRequest.edit', 'itemRequest.submit',
    'itemRequest.approve', 'itemRequest.reject', 'itemRequest.return', 'itemRequest.post',
    'equipmentIssue.view', 'equipmentIssue.create', 'equipmentIssue.edit', 'equipmentIssue.submit', 'equipmentIssue.approve', 'equipmentIssue.reject', 'equipmentIssue.return', 'equipmentIssue.post',
    'consumableIssue.view', 'consumableIssue.create', 'consumableIssue.edit', 'consumableIssue.submit', 'consumableIssue.approve', 'consumableIssue.reject', 'consumableIssue.return', 'consumableIssue.post',
    'inventory.view', 'inventory.condition.update', 'audit.view', 'users.manage', 'permissions.manage',
  ]),
  [ROLES.APPROVER]: Object.freeze([
    'home.view', 'dashboard.view', 'reports.view', 'generics.view', 'mis.view', 'password.change',
    'purchaseOrder.view', 'receipt.view', 'equipment.view', 'item.view',
    'itemRequest.view', 'equipmentIssue.view', 'consumableIssue.view', 'inventory.view',
  ]),
  [ENGINEER]: Object.freeze([
    'home.view', 'dashboard.view', 'reports.view', 'generics.view', 'mis.view', 'password.change',
    'purchaseOrder.view', 'purchaseOrder.create', 'purchaseOrder.edit',
    'receipt.view', 'equipment.view', 'equipment.create', 'equipment.edit', 'item.view',
    'itemRequest.view', 'itemRequest.create', 'itemRequest.edit', 'itemRequest.submit',
    'itemRequest.approve', 'itemRequest.reject', 'itemRequest.return',
    'equipmentIssue.view', 'equipmentIssue.create', 'equipmentIssue.edit', 'equipmentIssue.submit',
    'consumableIssue.view', 'consumableIssue.create', 'consumableIssue.edit', 'consumableIssue.submit',
    'inventory.view', 'inventory.condition.update',
  ]),
  [SUPERVISOR]: Object.freeze([
    'home.view', 'dashboard.view', 'reports.view', 'generics.view', 'mis.view', 'password.change',
    'purchaseOrder.view', 'receipt.view', 'receipt.create', 'receipt.edit', 'receipt.submit',
    'equipment.view', 'item.view',
    'itemRequest.view', 'itemRequest.create', 'itemRequest.edit', 'itemRequest.submit',
    'equipmentIssue.view', 'equipmentIssue.create', 'equipmentIssue.edit', 'equipmentIssue.submit',
    'consumableIssue.view', 'consumableIssue.create', 'consumableIssue.edit', 'consumableIssue.submit',
    'inventory.view', 'inventory.condition.update',
  ]),
  [AUDITOR]: Object.freeze([
    'home.view', 'dashboard.view', 'reports.view', 'generics.view', 'mis.view', 'password.change',
    'purchaseOrder.view', 'receipt.view', 'equipment.view', 'item.view',
    'itemRequest.view', 'equipmentIssue.view', 'consumableIssue.view',
    'inventory.view', 'audit.view',
  ]),
});

export const ALL_PERMISSIONS = Object.freeze([...new Set(Object.values(ROLE_PERMISSIONS).flat())].sort());

export function getPermissionsForRole(role) {
  return ROLE_PERMISSIONS[role] || [];
}

export function roleHasPermission(role, permission) {
  return getPermissionsForRole(role).includes(permission);
}
