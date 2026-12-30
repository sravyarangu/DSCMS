import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import test from 'node:test';
import { isStrongPassword } from '../utils/passwordPolicy.js';
import { generateToken } from '../utils/generateToken.js';

test('password policy requires length and all character classes', () => {
  assert.equal(isStrongPassword('ValidPassword9!'), true);
  assert.equal(isStrongPassword('short9!A'), false);
  assert.equal(isStrongPassword('lowercasepassword9!'), false);
  assert.equal(isStrongPassword('NoNumberPassword!'), false);
  assert.equal(isStrongPassword('NoSymbolPassword9'), false);
  assert.equal(isStrongPassword(`A${'a'.repeat(126)}1!`), false);
});

test('session tokens carry the session version for invalidation', () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-with-at-least-thirty-two-characters';
  try {
    const claims = jwt.verify(generateToken('user-object-id', 7), process.env.JWT_SECRET);
    assert.equal(claims.sub, 'user-object-id');
    assert.equal(claims.sessionVersion, 7);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
