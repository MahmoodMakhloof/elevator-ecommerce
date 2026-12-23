// Run: node --experimental-strip-types --test mobile/apps/customer/src/features/need/route-need.test.mjs
// (no test runner is installed in mobile/; this uses node:test, Node >= 22.6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEED_GROUPS, NEED_ROUTES, needAnswers, needDestination, needGroups, needHref } from './route-need.ts';

test('every choice is on the one screen, once', () => {
  const all = NEED_GROUPS.flatMap((g) => g.choices);
  assert.deepEqual(all, ['PARTS', 'REPAIR', 'MAINTENANCE', 'INSTALLATION', 'MODERNIZATION', 'PROJECT', 'CABIN']);
  assert.equal(new Set(all).size, all.length);
});

test('parts go to the open market, a project to a tender, a cabin to the studio', () => {
  assert.deepEqual(needHref('PARTS'), { pathname: '/request/new' });
  assert.deepEqual(needHref('PROJECT'), { pathname: '/tender/new' });
  assert.deepEqual(needHref('CABIN'), { pathname: '/project/studio' });
});

test('somebody in the trade gets «a technician or a company» last', () => {
  assert.equal(needGroups(false), NEED_GROUPS);
  assert.deepEqual(needGroups(true).map((g) => g.key), ['parts', 'project', 'work']);
});

test('a service opens the technician request with that service picked', () => {
  assert.deepEqual(needHref('REPAIR'), { pathname: '/technicians/request', params: { service: 'repair' } });
  assert.deepEqual(needHref('INSTALLATION'), { pathname: '/technicians/request', params: { service: 'installation' } });
});

test('one tap still answers both analytics questions', () => {
  assert.deepEqual(needAnswers('PARTS'), [{ step: 'KIND', answer: 'PARTS' }]);
  assert.deepEqual(needAnswers('MAINTENANCE'), [{ step: 'KIND', answer: 'WORK' }, { step: 'SCOPE', answer: 'SINGLE' }]);
  assert.deepEqual(needAnswers('PROJECT'), [{ step: 'KIND', answer: 'WORK' }, { step: 'SCOPE', answer: 'PROJECT' }]);
  assert.deepEqual(needAnswers('CABIN'), [{ step: 'KIND', answer: 'CABIN' }]);
});

test('destinations are the existing create screens', () => {
  assert.deepEqual({ ...NEED_ROUTES }, { PARTS: '/request/new', TECHNICIAN: '/technicians/request', TENDER: '/tender/new', CABIN: '/project/studio' });
  assert.equal(needDestination('MODERNIZATION'), 'TECHNICIAN');
});
