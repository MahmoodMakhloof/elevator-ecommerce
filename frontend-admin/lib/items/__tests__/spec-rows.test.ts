import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowsToSpecs, specsToRows } from '../spec-rows'

test('specsToRows renders every value as text', () => {
  assert.deepEqual(specsToRows({ mm: '16', speed: 2.5, features: ['A', 'B'] }), [
    { key: 'mm', value: '16' },
    { key: 'speed', value: '2.5' },
    { key: 'features', value: '["A","B"]' },
  ])
  assert.deepEqual(specsToRows(null), [])
  assert.deepEqual(specsToRows(['x']), [])
})

test('rowsToSpecs keeps original typed values for untouched rows', () => {
  const original = { speed: 2.5, features: ['A', 'B'], origin: 'ITALY' }
  const rows = specsToRows(original)
  assert.deepEqual(rowsToSpecs(rows, original), original)
})

test('rowsToSpecs stores edited rows as trimmed text and drops blank rows', () => {
  const original = { speed: 2.5 }
  assert.deepEqual(
    rowsToSpecs(
      [
        { key: 'speed', value: ' 1.6 m/s ' },
        { key: '  ', value: 'x' },
        { key: 'origin', value: '' },
        { key: ' القدرة ', value: '10 حصان' },
      ],
      original,
    ),
    { speed: '1.6 m/s', القدرة: '10 حصان' },
  )
})

test('rowsToSpecs returns {} when all rows are removed so the clear reaches the API', () => {
  assert.deepEqual(rowsToSpecs([], { mm: '16' }), {})
})
