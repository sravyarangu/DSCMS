import assert from 'node:assert/strict';
import test from 'node:test';
import { getPermissionsForRole, roleHasPermission } from '../config/permissions.js';
import { ROLES } from '../config/roles.js';

test('role permission matrix follows distinct operational responsibilities', () => {
  assert.ok(roleHasPermission(ROLES.SUPERVISOR, 'receipt.create'));
  assert.ok(roleHasPermission(ROLES.SUPERVISOR, 'receipt.submit'));
  assert.ok(roleHasPermission(ROLES.SUPERVISOR, 'inventory.condition.update'));
  assert.ok(!roleHasPermission(ROLES.ENGINEER, 'receipt.create'));
  assert.ok(roleHasPermission(ROLES.ENGINEER, 'inventory.condition.update'));
  assert.ok(roleHasPermission(ROLES.ADMINISTRATIVE, 'inventory.condition.update'));
  assert.ok(roleHasPermission(ROLES.ENGINEER, 'itemRequest.submit'));
  assert.ok(roleHasPermission(ROLES.ENGINEER, 'itemRequest.approve'));
  assert.ok(roleHasPermission(ROLES.ENGINEER, 'itemRequest.reject'));
  assert.ok(roleHasPermission(ROLES.ENGINEER, 'itemRequest.return'));
  assert.ok(!roleHasPermission(ROLES.ENGINEER, 'itemRequest.post'));
  assert.ok(roleHasPermission(ROLES.ADMINISTRATIVE, 'itemRequest.post'));
  assert.ok(!roleHasPermission(ROLES.SUPERVISOR, 'itemRequest.post'));
});

test('read-only auditor receives read access and no transaction mutations', () => {
  const permissions = getPermissionsForRole(ROLES.AUDITOR);
  assert.ok(permissions.includes('inventory.view'));
  assert.ok(permissions.includes('audit.view'));
  assert.ok(permissions.every((permission) => permission.endsWith('.view') || permission === 'password.change'));
  assert.ok(!permissions.some((permission) => /\.(create|edit|submit|approve|reject|return|post|delete|manage)$/.test(permission)));
});

test('unknown roles receive no permissions', () => {
  assert.deepEqual(getPermissionsForRole('Unknown'), []);
});

test('Approvers receive request-view permissions without default workflow mutations', () => {
  assert.ok(roleHasPermission(ROLES.APPROVER, 'itemRequest.view'));
  assert.ok(roleHasPermission(ROLES.APPROVER, 'equipmentIssue.view'));
  assert.ok(!roleHasPermission(ROLES.APPROVER, 'itemRequest.submit'));
  assert.ok(!roleHasPermission(ROLES.APPROVER, 'itemRequest.approve'));
  assert.ok(!roleHasPermission(ROLES.APPROVER, 'itemRequest.post'));
});
