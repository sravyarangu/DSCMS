import assert from 'node:assert/strict';
import test from 'node:test';
import User from '../models/User.js';
import { toPublicUser } from '../services/authService.js';
import { ROLES } from '../config/roles.js';

test('user schema has unique identifiers and optional unique employee IDs', () => {
  const indexes = User.schema.indexes();
  assert.ok(indexes.some(([keys, options]) => keys.userId === 1 && options.unique));
  assert.ok(indexes.some(([keys, options]) => keys.username === 1 && options.unique && options.sparse));
  assert.ok(indexes.some(([keys, options]) => keys.employeeId === 1 && options.unique && options.sparse));
  const user = new User();
  assert.deepEqual(user.assignedSystems, []);
  assert.deepEqual(user.assignedSubSystems, []);
});

test('legacy user records receive a username and department compatibility value on save', async () => {
  const legacyUser = new User({
    userId: 'LEGACY001',
    name: 'Legacy User',
    email: 'legacy@example.invalid',
    passwordHash: 'not-used-by-this-test',
    role: ROLES.ENGINEER,
    section: 'Control Systems',
  });
  await legacyUser.validate();
  assert.equal(legacyUser.username, 'legacy001');
  assert.equal(legacyUser.department, 'Control Systems');
  legacyUser.department = 'Updated Department';
  await legacyUser.validate();
  assert.equal(legacyUser.section, 'Updated Department');
});

test('public user data includes current assignments but excludes password hashes', () => {
  const user = toPublicUser({
    _id: 'user-object-id',
    userId: 'ENG001',
    username: 'eng001',
    name: 'Engineer One',
    email: 'engineer@example.invalid',
    role: ROLES.ENGINEER,
    department: 'Control Systems',
    assignedSystems: ['System A'],
    assignedSubSystems: ['Subsystem A'],
    employeeId: 'EMP001',
    designation: 'Engineer',
    phone: '',
    isActive: true,
    passwordHash: 'secret-hash',
  });
  assert.equal(user.username, 'eng001');
  assert.deepEqual(user.assignedSystems, ['System A']);
  assert.deepEqual(user.assignedSubSystems, ['Subsystem A']);
  assert.equal(Object.hasOwn(user, 'passwordHash'), false);
});
