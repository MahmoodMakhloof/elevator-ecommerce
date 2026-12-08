// Run: node --experimental-strip-types --test mobile/apps/customer/src/features/onboarding/role-rules.test.mjs
// (no test runner in mobile/; node:test, Node >= 22.6). v11 roles: declaredRole from the server decides the Home.
import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveRole, syncedDeviceRole } from './roleRules.ts';

test('signed in: the server declaredRole wins over the device choice', () => {
  // The owner's bug: A-Welcome «فني» on the device, «مالك عقار» saved on the server.
  assert.equal(effectiveRole({ proType: null, declaredRole: 'OWNER' }, 'TECHNICIAN', true), 'OWNER');
  assert.equal(effectiveRole({ proType: null, declaredRole: 'TECHNICIAN' }, 'OWNER', true), 'TECHNICIAN');
  assert.equal(effectiveRole({ proType: null, declaredRole: 'COMPANY' }, null, true), 'COMPANY');
});

test('signed in: null → customer home, even with a stale device «فني»', () => {
  assert.equal(effectiveRole({ proType: null, declaredRole: null }, 'TECHNICIAN', true), 'OWNER');
});

test('a verified provider never overrides an explicit OWNER', () => {
  assert.equal(effectiveRole({ proType: 'TECHNICIAN', declaredRole: 'OWNER' }, null, true), 'OWNER');
  assert.equal(effectiveRole({ proType: 'COMPANY', declaredRole: null }, null, true), 'OWNER');
});

test('older API (no declaredRole field): verified type, else owner; never the device', () => {
  assert.equal(effectiveRole({ proType: 'COMPANY' }, 'TECHNICIAN', true), 'COMPANY');
  assert.equal(effectiveRole({ proType: null }, 'TECHNICIAN', true), 'OWNER');
});

test('guest: the A-Welcome choice on the device, else owner', () => {
  assert.equal(effectiveRole(null, 'TECHNICIAN', false), 'TECHNICIAN');
  assert.equal(effectiveRole(null, null, false), 'OWNER');
});

test('device migration: the server wins, nothing to do when they agree or the server has not answered', () => {
  assert.equal(syncedDeviceRole('OWNER', 'TECHNICIAN'), 'OWNER');
  assert.equal(syncedDeviceRole(null, 'COMPANY'), 'OWNER');
  assert.equal(syncedDeviceRole('TECHNICIAN', 'TECHNICIAN'), null);
  assert.equal(syncedDeviceRole(undefined, 'TECHNICIAN'), null);
});
