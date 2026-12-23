// Run: node --experimental-strip-types --test mobile/apps/customer/src/features/home/motion.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMotion } from './motion.ts';

const request = (id, createdAt, offersCount = 0, extra = {}) => ({ id, createdAt, offersCount, ...extra });
const other = (kind, id, at, group, offers = 0) => ({
  item: { kind, key: `${kind}:${id}`, at },
  view: { group, ask: group === 'reply' ? { offers } : null },
});

test("a technician's offers wait for the customer like the traders'", () => {
  const a = request('a', '2026-12-20', 3);
  const m = buildMotion({ needsReply: [a], open: [a], others: [other('job', 'j', '2026-12-22', 'reply', 1)] });
  assert.deepEqual(m.reply.map((e) => e.key), ['job:j', 'request:a']);
  assert.deepEqual(m.offers, { count: 4, on: 2 });
  assert.equal(m.running.length, 0);
});

test('a transfer waits too, and is not counted as an offer', () => {
  const m = buildMotion({ needsReply: [], open: [], others: [other('order', 'o', '2026-12-22', 'reply')] });
  assert.equal(m.reply.length, 1);
  assert.deepEqual(m.offers, { count: 0, on: 0 });
});

test('open requests without offers run, newest first; finished ones show nowhere', () => {
  const a = request('a', '2026-12-20');
  const b = request('b', '2026-12-10', 0, { extendedAt: '2026-12-23' });
  const m = buildMotion({
    needsReply: [],
    open: [a, b],
    others: [other('job', 'j', '2026-12-21', 'running'), other('order', 'o', '2026-12-22', 'running'), other('job', 'k', '2026-12-23', 'done')],
  });
  assert.deepEqual(m.running.map((e) => e.key), ['request:b', 'order:o', 'job:j', 'request:a']);
  assert.deepEqual(m.waiting, { requests: 2, jobs: 1 });
});

test('a request whose trader was already contacted runs, it does not wait for an offer', () => {
  const a = request('a', '2026-12-20', 2);
  const m = buildMotion({ needsReply: [], open: [a], others: [] });
  assert.deepEqual(m.running.map((e) => e.key), ['request:a']);
  assert.deepEqual(m.waiting, { requests: 0, jobs: 0 });
});
