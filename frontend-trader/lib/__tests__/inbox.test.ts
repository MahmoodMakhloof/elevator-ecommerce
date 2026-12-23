import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendPage, chipCounts, inboxAction, inboxTag, invoiceRow, isServerKind, listsActive, mergeFirstPage, mergeRows, orderPreviewTitle, returnRow, visibleKinds, type InboxRow } from '../inbox'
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

test('returns: bucket, action and link like the app', () => {
  const base = { id: 'r1', returnNumber: 'RET-1', reason: 'Wrong part', requestedAt: '2026-12-01T10:00:00Z', order: { id: 'o', orderNumber: 'ORD-9', status: 'DELIVERED' } }
  const waiting = returnRow({ ...base, status: 'REQUESTED' })
  assert.equal(waiting.kind, 'RETURN')
  assert.equal(waiting.bucket, 'NEW')
  assert.equal(waiting.title, 'ORD-9')
  assert.equal(waiting.reference, 'Wrong part')
  assert.equal(waiting.link, '/dashboard/returns/r1')
  assert.equal(inboxAction(waiting), 'reply')
  const approved = returnRow({ ...base, status: 'APPROVED' })
  assert.equal(approved.bucket, 'ACTIVE')
  assert.equal(inboxAction(approved), 'confirmReceipt')
  assert.deepEqual(inboxTag(approved), { key: 'confirmReceipt', tone: 'active' })
  assert.equal(returnRow({ ...base, status: 'COMPLETED' }).bucket, 'DONE')
  assert.equal(inboxAction(returnRow({ ...base, status: 'PROCESSING' })), null)
})

test('invoices: always waiting, upload the receipt, opens the balance page', () => {
  const row = invoiceRow({ id: 'i1', number: 'INV-7', amount: 150, dueDate: '2026-12-10T00:00:00Z', status: 'ISSUED' })
  assert.equal(row.bucket, 'NEW')
  assert.equal(row.amount, 150)
  assert.equal(row.link, '/dashboard/balance')
  assert.deepEqual(inboxTag(row), { key: 'uploadReceipt', tone: 'new' })
  assert.equal(isServerKind('INVOICE'), false)
  assert.equal(isServerKind('TENDER'), true)
})

test('mergeRows: invoices pinned, newest first, older extras wait for the server pages', () => {
  const row = (id: string, kind: InboxRow['kind'], createdAt: string): InboxRow => ({ id, kind, sourceId: id, title: id, reference: null, status: 'X', bucket: 'NEW', createdAt, deadline: null, link: '/' })
  const server = [row('s1', 'PART_ORDER', '2026-12-05T00:00:00Z'), row('s2', 'PART_ORDER', '2026-12-03T00:00:00Z')]
  const extra = [row('r-new', 'RETURN', '2026-12-04T00:00:00Z'), row('r-old', 'RETURN', '2026-11-01T00:00:00Z'), row('inv', 'INVOICE', '2026-10-01T00:00:00Z')]
  assert.deepEqual(mergeRows(server, extra, false).map((r) => r.id), ['inv', 's1', 'r-new', 's2'])
  assert.deepEqual(mergeRows(server, extra, true).map((r) => r.id), ['inv', 's1', 'r-new', 's2', 'r-old'])
  assert.deepEqual(mergeRows([], extra, false).map((r) => r.id), ['inv', 'r-new', 'r-old'])
})

test('a store order reads as what was ordered, with its quantity; without a preview the row keeps its number', () => {
  const preview = { name: 'Contactor 32A', nameAr: 'كونتاكتور 32 أمبير', image: null, quantity: 4, lines: 2 }
  assert.equal(orderPreviewTitle({ kind: 'PART_ORDER', preview }, true), 'كونتاكتور 32 أمبير × 4')
  assert.equal(orderPreviewTitle({ kind: 'PART_ORDER', preview: { ...preview, quantity: 1 } }, false), 'Contactor 32A')
  assert.equal(orderPreviewTitle({ kind: 'PART_ORDER', preview: { ...preview, nameAr: null, quantity: 1 } }, true), 'Contactor 32A')
  assert.equal(orderPreviewTitle({ kind: 'PART_ORDER', preview: null }, true), null)
  assert.equal(orderPreviewTitle({ kind: 'PART_ORDER' }, true), null)
  assert.equal(orderPreviewTitle({ kind: 'PART_REQUEST', preview }, true), null)
})
