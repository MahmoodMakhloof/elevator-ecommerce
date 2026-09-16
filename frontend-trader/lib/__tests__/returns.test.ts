import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  countReturnBuckets,
  matchesReturnSearch,
  returnBucket,
  returnLineValue,
  returnProgress,
  returnValue,
  traderReturnActions,
} from '../returns'

test('buckets group statuses the way the stat cards read', () => {
  assert.equal(returnBucket('REQUESTED'), 'needsReply')
  assert.equal(returnBucket('UNDER_REVIEW'), 'needsReply')
  assert.equal(returnBucket('APPROVED'), 'awaitingReceipt')
  assert.equal(returnBucket('PROCESSING'), 'awaitingPlatform')
  for (const s of ['COMPLETED', 'REJECTED', 'CANCELLED']) assert.equal(returnBucket(s), 'closed')
  assert.deepEqual(
    countReturnBuckets([
      { status: 'REQUESTED' },
      { status: 'UNDER_REVIEW' },
      { status: 'APPROVED' },
      { status: 'PROCESSING' },
      { status: 'REJECTED' },
      { status: 'COMPLETED' },
    ]),
    { needsReply: 2, awaitingReceipt: 1, awaitingPlatform: 1, closed: 2 },
  )
})

test('supplier actions mirror the backend trader transitions', () => {
  assert.deepEqual(traderReturnActions('REQUESTED'), ['UNDER_REVIEW', 'APPROVED', 'REJECTED'])
  assert.deepEqual(traderReturnActions('UNDER_REVIEW'), ['APPROVED', 'REJECTED'])
  assert.deepEqual(traderReturnActions('APPROVED'), ['PROCESSING'])
  for (const s of ['PROCESSING', 'COMPLETED', 'REJECTED', 'CANCELLED', 'NOPE']) {
    assert.deepEqual(traderReturnActions(s), [])
  }
})

test('line value uses the returned quantity, not the ordered subtotal', () => {
  const line = { quantity: 2, orderItem: { supplierPrice: '150.5', supplierSubtotal: 752.5 } as never }
  assert.equal(returnLineValue(line), 301)
  assert.equal(returnLineValue({ quantity: 2, orderItem: { supplierPrice: null } as never }), null)
  assert.equal(
    returnValue({
      returnItems: [
        { quantity: 1, orderItem: { supplierPrice: 100 } },
        { quantity: 3, orderItem: { supplierPrice: null } },
        { quantity: 2, orderItem: { supplierPrice: 50 } },
      ] as never,
    }),
    200,
  )
  assert.equal(returnValue({ returnItems: [] }), null)
})

test('progress stops on the step where a return was rejected or cancelled', () => {
  assert.deepEqual(returnProgress({ status: 'REQUESTED' }), { done: 1, stoppedAt: null, outcome: 'active' })
  assert.deepEqual(returnProgress({ status: 'PROCESSING' }), { done: 3, stoppedAt: null, outcome: 'active' })
  assert.deepEqual(returnProgress({ status: 'COMPLETED' }), { done: 4, stoppedAt: null, outcome: 'completed' })
  assert.deepEqual(returnProgress({ status: 'REJECTED' }), { done: 1, stoppedAt: 1, outcome: 'rejected' })
  assert.deepEqual(
    returnProgress({ status: 'CANCELLED', approvedAt: '2026-09-01T00:00:00Z' }),
    { done: 2, stoppedAt: 2, outcome: 'cancelled' },
  )
})

test('search matches order and return numbers', () => {
  const r = { returnNumber: 'RET-2026-000012', order: { orderNumber: 'ORD-7781' } as never }
  assert.equal(matchesReturnSearch(r, ''), true)
  assert.equal(matchesReturnSearch(r, 'ord-77'), true)
  assert.equal(matchesReturnSearch(r, '000012'), true)
  assert.equal(matchesReturnSearch(r, 'xyz'), false)
})
