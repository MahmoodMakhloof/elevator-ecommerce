import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendPage, chipCounts, inboxAction, inboxTag, listsActive, mergeFirstPage, visibleKinds } from '../inbox'
import type { BusinessHome } from '../types/business'

const home: BusinessHome = {
  filters: { all: 12, awaitingPrice: 5, partRequests: 7, storeOrders: 4, tenders: 1, cabinOrders: null },
  byKind: {},
}

test('chips: null in /business/home hides the chip', () => {
  assert.deepEqual(visibleKinds(['PART_REQUEST', 'PART_ORDER', 'CABIN_ORDER', 'TENDER'], home), ['PART_REQUEST', 'PART_ORDER', 'TENDER'])
  assert.deepEqual(visibleKinds(['CABIN_ORDER'], null), ['CABIN_ORDER'])
})

test('chip counts come from home.filters; «ينتظر سعرك» = awaitingPrice', () => {
  const c = chipCounts(['PART_REQUEST', 'PART_ORDER', 'TENDER', 'CABIN_ORDER'], home)
  assert.equal(c.all, 12)
  assert.deepEqual(c.byKind, { PART_REQUEST: 5, PART_ORDER: 4, TENDER: 1 })
})

test('fallback counts: awaiting price = NEW only, others NEW + ACTIVE, all = everything open', () => {
  const c = chipCounts(['PART_REQUEST', 'PART_ORDER'], null, { PART_REQUEST: { NEW: 3, ACTIVE: 2 }, PART_ORDER: { NEW: 1, ACTIVE: 4 } })
  assert.deepEqual(c.byKind, { PART_REQUEST: 3, PART_ORDER: 5 })
  assert.equal(c.all, 10)
})

test('«قيد التنفيذ» is listed under every chip but «ينتظر سعرك»', () => {
  assert.equal(listsActive('all'), true)
  assert.equal(listsActive('PART_ORDER'), true)
  assert.equal(listsActive('PART_REQUEST'), false)
})

test('actions follow the real status (same as the app)', () => {
  assert.equal(inboxAction({ kind: 'PART_REQUEST', bucket: 'NEW', status: 'OPEN' }), 'price')
  assert.equal(inboxAction({ kind: 'PART_REQUEST', bucket: 'ACTIVE', status: 'OPEN' }), null)
  assert.equal(inboxAction({ kind: 'PART_ORDER', bucket: 'NEW', status: 'ASSIGNED' }), 'ship')
  assert.equal(inboxAction({ kind: 'PART_ORDER', bucket: 'ACTIVE', status: 'SHIPPED' }), 'confirmDelivery')
  assert.equal(inboxAction({ kind: 'CABIN_ORDER', bucket: 'NEW', status: 'PENDING' }), 'accept')
  assert.equal(inboxAction({ kind: 'CABIN_ORDER', bucket: 'ACTIVE', status: 'PROCESSING' }), 'ship')
  assert.equal(inboxAction({ kind: 'CABIN_ORDER', bucket: 'ACTIVE', status: 'CONFIRMED' }), 'updateStatus')
  assert.equal(inboxAction({ kind: 'TENDER', bucket: 'NEW', status: 'OPEN' }), 'price')
  assert.equal(inboxAction({ kind: 'TENDER', bucket: 'ACTIVE', status: 'CLOSED' }), null)
})

test('tags: offer sent, action, or the bucket', () => {
  assert.deepEqual(inboxTag({ kind: 'PART_REQUEST', bucket: 'ACTIVE', status: 'OPEN' }, true), { key: 'offerSent', tone: 'active' })
  assert.deepEqual(inboxTag({ kind: 'PART_ORDER', bucket: 'NEW', status: 'ASSIGNED' }), { key: 'ship', tone: 'new' })
  assert.deepEqual(inboxTag({ kind: 'PART_ORDER', bucket: 'ACTIVE', status: 'PROCESSING' }), { key: 'ACTIVE', tone: 'active' })
})

test('paging: append skips duplicates; a polled page 1 keeps later pages', () => {
  const a = [{ id: '1' }, { id: '2' }]
  assert.deepEqual(appendPage(a, [{ id: '2' }, { id: '3' }]), [{ id: '1' }, { id: '2' }, { id: '3' }])
  const shown = [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }]
  assert.deepEqual(mergeFirstPage(shown, [{ id: '0' }, { id: '1' }], 2), [{ id: '0' }, { id: '1' }, { id: '3' }, { id: '4' }])
  assert.deepEqual(mergeFirstPage(null, [{ id: '9' }], 2), [{ id: '9' }])
})
