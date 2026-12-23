// Run: node --experimental-strip-types --test mobile/apps/customer/src/features/onboarding/role-rules.test.mjs
// (no test runner in mobile/; node:test, Node >= 22.6). The four states of the app: guest, customer, technician, company.
import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveRole, isVerifiedRole } from './roleRules.ts';

const approved = '2026-12-01T00:00:00.000Z';

test('a guest has no role: always the common Home', () => {
  // The owner's bug (2026-12-23): «لسه مسجلتش دخول وكاتب فني».
  assert.equal(effectiveRole(null), 'OWNER');
  assert.equal(effectiveRole(undefined), 'OWNER');
  assert.equal(isVerifiedRole(null), false);
});

test('signed in: the declaredRole of the server decides, null → customer', () => {
  assert.equal(effectiveRole({ proType: null, declaredRole: 'OWNER' }), 'OWNER');
  assert.equal(effectiveRole({ proType: null, declaredRole: 'TECHNICIAN' }), 'TECHNICIAN');
  assert.equal(effectiveRole({ proType: null, declaredRole: 'COMPANY' }), 'COMPANY');
  assert.equal(effectiveRole({ proType: null, declaredRole: null }), 'OWNER');
});

test('a verified provider never overrides an explicit OWNER', () => {
  assert.equal(effectiveRole({ proType: 'TECHNICIAN', declaredRole: 'OWNER' }), 'OWNER');
  assert.equal(effectiveRole({ proType: 'COMPANY', declaredRole: null }), 'OWNER');
});

test('older API (no declaredRole field): verified type, else owner', () => {
  assert.equal(effectiveRole({ proType: 'COMPANY' }), 'COMPANY');
  assert.equal(effectiveRole({ proType: null }), 'OWNER');
});

test('verified is for the role the person says they have', () => {
  assert.equal(isVerifiedRole({ proType: 'TECHNICIAN', declaredRole: 'TECHNICIAN', proVerifiedAt: approved }), true);
  assert.equal(isVerifiedRole({ proType: 'COMPANY', declaredRole: 'COMPANY', proVerifiedAt: approved }), true);
  assert.equal(isVerifiedRole({ proType: 'TECHNICIAN', declaredRole: 'COMPANY', proVerifiedAt: approved }), false);
  assert.equal(isVerifiedRole({ proType: 'TECHNICIAN', declaredRole: 'TECHNICIAN', proVerifiedAt: null }), false);
  assert.equal(isVerifiedRole({ proType: 'TECHNICIAN', declaredRole: 'OWNER', proVerifiedAt: approved }), false);
});
