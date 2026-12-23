// Run: node --experimental-strip-types --test mobile/packages/core/src/auth/names.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { realName } from './names.ts';

test('a real name stays', () => {
  assert.equal(realName(' كريم فؤاد '), 'كريم فؤاد');
});

test('the name an account is opened with is no name', () => {
  for (const n of ['عميل مونترا', 'Montra customer', '', null, undefined]) assert.equal(realName(n), '');
});
