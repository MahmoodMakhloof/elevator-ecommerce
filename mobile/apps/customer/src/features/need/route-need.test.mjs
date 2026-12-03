// Run: node --experimental-strip-types --test mobile/apps/customer/src/features/need/route-need.test.mjs
// (no test runner is installed in mobile/; this uses node:test, Node >= 22.6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEED_ROUTES, nextNeedStep } from './route-need.ts';

test('asks the first question when nothing is answered', () => {
  assert.deepEqual(nextNeedStep(null, null), { type: 'ask', step: 'KIND' });
});

test('routes parts straight to the open market', () => {
  assert.deepEqual(nextNeedStep('PARTS', null), { type: 'route', destination: 'PARTS' });
  assert.deepEqual(nextNeedStep('PARTS', 'PROJECT'), { type: 'route', destination: 'PARTS' });
});

test('asks the scope question for work', () => {
  assert.deepEqual(nextNeedStep('WORK', null), { type: 'ask', step: 'SCOPE' });
});

test('routes a single job to the technician flow and a project to a tender', () => {
  assert.deepEqual(nextNeedStep('WORK', 'SINGLE'), { type: 'route', destination: 'TECHNICIAN' });
  assert.deepEqual(nextNeedStep('WORK', 'PROJECT'), { type: 'route', destination: 'TENDER' });
});

test('destinations are the existing create screens', () => {
  assert.deepEqual({ ...NEED_ROUTES }, { PARTS: '/request/new', TECHNICIAN: '/technicians/request', TENDER: '/tender/new' });
});
