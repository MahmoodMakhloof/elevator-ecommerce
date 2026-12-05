import { test } from 'node:test'
import assert from 'node:assert/strict'
import { byDueDate } from '../due-date'

test('oldest due first, missing due dates last', () => {
  const list = [
    { id: 'none', dueDate: null },
    { id: 'late', dueDate: '2026-12-20' },
    { id: 'bad', dueDate: 'not a date' },
    { id: 'early', dueDate: '2026-11-01' },
  ]
  assert.deepEqual([...list].sort(byDueDate).map((i) => i.id).slice(0, 2), ['early', 'late'])
  assert.deepEqual(new Set([...list].sort(byDueDate).slice(2).map((i) => i.id)), new Set(['none', 'bad']))
})
