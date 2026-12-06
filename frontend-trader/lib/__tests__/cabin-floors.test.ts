import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CABIN_FLOORS, cabinFloor } from '../cabin-floors'

test('an offer sits on the design floor', () => {
  assert.equal(cabinFloor({ status: 'PENDING', depositStatus: 'PENDING' }, true), 0)
})

test('the deposit floor until the deposit is settled', () => {
  assert.equal(cabinFloor({ status: 'PENDING', depositStatus: 'PENDING' }), 1)
  assert.equal(cabinFloor({ status: 'PENDING', depositStatus: 'RECEIPT_SUBMITTED' }), 1)
  assert.equal(cabinFloor({ status: 'PENDING', depositStatus: 'CONFIRMED' }), 2)
  assert.equal(cabinFloor({ status: 'PENDING', depositStatus: 'WAIVED' }), 2)
})

test('production, shipping and delivery', () => {
  assert.equal(cabinFloor({ status: 'CONFIRMED' }), 2)
  assert.equal(cabinFloor({ status: 'PROCESSING' }), 2)
  assert.equal(cabinFloor({ status: 'SHIPPED' }), 3)
})

test('delivery completes every floor (no pending installation step)', () => {
  assert.equal(cabinFloor({ status: 'DELIVERED' }), CABIN_FLOORS.length)
  assert.equal(cabinFloor({ status: 'DELIVERED' }), 5)
})

test('the last floor is delivery: the factory never installs', () => {
  assert.equal(CABIN_FLOORS[CABIN_FLOORS.length - 1], 'delivered')
  assert.ok(!(CABIN_FLOORS as readonly string[]).includes('install'))
})

test('cancelled orders have no floors', () => {
  assert.equal(cabinFloor({ status: 'CANCELLED' }), null)
  assert.equal(cabinFloor({ status: 'DELIVERY_FAILED' }), null)
})
