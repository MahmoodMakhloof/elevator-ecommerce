import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearedModel, fromApi, isCleared, normalizeModel, toApi, validate, normalizeTime } from '../opening-hours';

test('opening hours model mirrors the server rules', () => {
  const api = { days: [{ day: 6, open: '09:00', close: '21:00' }, { day: 0, open: '09:00', close: '14:00' }, { day: 0, open: '17:00', close: '22:00' }], note: 'x' };
  const m = fromApi(api);
  assert.equal(m.days[0].day, 6); assert.equal(m.days[1].ranges.length, 2);
  assert.deepEqual(toApi(m)?.days.length, 3);
  assert.deepEqual(validate(m), {});
  m.days[1].ranges[1] = { open: '13:00', close: '18:00' }; assert.equal(validate(m)[0], 'overlap');
  m.days[1].ranges[1] = { open: '18:00', close: '02:00' }; assert.deepEqual(validate(m), {});
  m.days[1].ranges[1] = { open: '25:00', close: '02:00' }; assert.equal(validate(m)[0], 'time');
  m.days[1].ranges[1] = { open: '10:00', close: '10:00' }; assert.equal(validate(m)[0], 'empty');
  assert.equal(normalizeTime('9:5'), '09:05'); assert.equal(normalizeTime('٩:٠٠'), '09:00'); assert.equal(normalizeTime('0930'), '09:30');
  assert.deepEqual(fromApi(null).days.every(d => d.ranges.length === 0), true);
})

test('saving normalizes typed times; clearing sends null', () => {
  const m = fromApi({ days: [{ day: 6, open: '9:0', close: '2100' }] });
  const n = normalizeModel(m);
  assert.deepEqual(n.days[0].ranges[0], { open: '09:00', close: '21:00' });
  assert.deepEqual(validate(n), {});
  assert.equal(toApi(fromApi(null)), null);
  const cleared = clearedModel(fromApi({ days: [{ day: 0, open: '09:00', close: '17:00' }], note: 'x' }));
  assert.equal(isCleared(cleared), true);
  assert.equal(toApi(cleared), null);
  assert.notEqual(toApi({ ...cleared, note: 'by appointment' }), null);
})
