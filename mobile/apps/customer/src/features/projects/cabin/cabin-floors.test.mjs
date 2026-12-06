// Run: node --experimental-strip-types --test mobile/apps/customer/src/features/projects/cabin/cabin-floors.test.mjs
// (no test runner is installed in mobile/; node:test, Node >= 22.6). Mirrors frontend-client/lib/cabin/floors.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CABIN_FLOOR_KEYS, cabinFloor, cabinNeedsInstaller } from './floors.ts';

test('five floors ending with delivery', () => {
  assert.equal(CABIN_FLOOR_KEYS.length, 5);
  assert.equal(CABIN_FLOOR_KEYS[4], 'delivered');
});

test('pending waits on the deposit until it is settled', () => {
  assert.equal(cabinFloor({ status: 'PENDING', depositStatus: 'PENDING' }), 1);
  assert.equal(cabinFloor({ status: 'PENDING', depositStatus: 'RECEIPT_SUBMITTED' }), 1);
  assert.equal(cabinFloor({ status: 'PENDING', depositStatus: 'CONFIRMED' }), 2);
  assert.equal(cabinFloor({ status: 'PENDING', depositStatus: 'WAIVED' }), 2);
  assert.equal(cabinFloor({ status: 'PENDING' }), 1);
});

test('manufacturing, shipping and delivered', () => {
  assert.equal(cabinFloor({ status: 'CONFIRMED' }), 2);
  assert.equal(cabinFloor({ status: 'PROCESSING' }), 2);
  assert.equal(cabinFloor({ status: 'SHIPPED' }), 3);
  assert.equal(cabinFloor({ status: 'DELIVERED' }), 5);
  assert.equal(cabinFloor({ status: 'completed' }), 5);
});

test('cancelled or unknown shows no floors', () => {
  assert.equal(cabinFloor({ status: 'CANCELLED' }), null);
  assert.equal(cabinFloor({ status: 'WHATEVER' }), null);
});

test('installer request from shipping on', () => {
  assert.equal(cabinNeedsInstaller('PROCESSING'), false);
  assert.equal(cabinNeedsInstaller('SHIPPED'), true);
  assert.equal(cabinNeedsInstaller('DELIVERED'), true);
  assert.equal(cabinNeedsInstaller('COMPLETED'), true);
  assert.equal(cabinNeedsInstaller('CANCELLED'), false);
});
