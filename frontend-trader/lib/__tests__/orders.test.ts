import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  countOrdersByTab,
  filterOrders,
  formatShippingAddress,
  getDeliveryFailure,
  getOrderProgress,
  getOrderTab,
  getPrimaryAction,
  hasBalanceDueAtDoor,
  isShippingOverdue,
  lineTotal,
  localizedItemName,
  orderItemImageUrl,
  paginate,
  summarizeItems,
} from '../orders'

const o = (status: string, orderNumber = 'ORD-1', name = 'أحمد علي') =>
  ({ status, order: { orderNumber, user: { name } } }) as never

test('groups statuses into tabs', () => {
  assert.equal(getOrderTab('ASSIGNED'), 'needsShipping')
  assert.equal(getOrderTab('ACCEPTED'), 'needsShipping')
  assert.equal(getOrderTab('SHIPPED'), 'onTheWay')
  assert.equal(getOrderTab('CASH_RECEIVED'), 'delivered')
  assert.equal(getOrderTab('RE_SCHEDULED'), 'deliveryIssues')
  assert.equal(getOrderTab('REJECTED'), 'cancelled')
  assert.equal(getOrderTab('PENDING'), 'all')
})

test('counts per tab', () => {
  const counts = countOrdersByTab([o('ASSIGNED'), o('ACCEPTED'), o('SHIPPED'), o('CANCELLED')])
  assert.equal(counts.all, 4)
  assert.equal(counts.needsShipping, 2)
  assert.equal(counts.onTheWay, 1)
  assert.equal(counts.cancelled, 1)
  assert.equal(counts.delivered, 0)
})

test('filters by tab and search (order number, Arabic name normalisation)', () => {
  const list = [o('ASSIGNED', 'ORD-100', 'أحمد'), o('SHIPPED', 'ORD-200', 'منى'), o('ASSIGNED', 'ORD-300', 'سارة')]
  assert.equal(filterOrders(list, 'needsShipping', '').length, 2)
  assert.equal(filterOrders(list, 'all', 'ord-2').length, 1)
  assert.equal(filterOrders(list, 'all', 'احمد').length, 1)
  assert.equal(filterOrders(list, 'onTheWay', 'سارة').length, 0)
  assert.equal(filterOrders(list, 'all', '١٠٠').length, 1)
})

test('paginates and clamps the page', () => {
  const items = Array.from({ length: 45 }, (_, i) => i)
  assert.deepEqual(paginate(items, 1).items.length, 20)
  assert.equal(paginate(items, 3).items.length, 5)
  assert.equal(paginate(items, 9).page, 3)
  assert.equal(paginate([], 1).totalPages, 1)
})

test('primary action per status', () => {
  assert.equal(getPrimaryAction('ASSIGNED'), 'ship')
  assert.equal(getPrimaryAction('ACCEPTED'), 'ship')
  assert.equal(getPrimaryAction('SHIPPED'), 'deliver')
  assert.equal(getPrimaryAction('DELIVERY_FAILED'), null)
  assert.equal(getPrimaryAction('DELIVERED'), null)
})

test('overdue only for unshipped orders older than 24h', () => {
  const now = new Date('2026-09-16T12:00:00Z')
  const old = '2026-09-15T11:00:00Z'
  const fresh = '2026-09-16T01:00:00Z'
  assert.equal(isShippingOverdue({ status: 'ASSIGNED', assignedAt: old, createdAt: old } as never, now), true)
  assert.equal(isShippingOverdue({ status: 'ASSIGNED', assignedAt: fresh, createdAt: old } as never, now), false)
  assert.equal(isShippingOverdue({ status: 'SHIPPED', assignedAt: old, createdAt: old } as never, now), false)
  assert.equal(isShippingOverdue({ status: 'ASSIGNED', assignedAt: null, createdAt: old } as never, now), true)
})

test('progress branches', () => {
  assert.deepEqual(getOrderProgress('SHIPPED').steps, ['done', 'current', 'upcoming'])
  assert.equal(getOrderProgress('DELIVERY_FAILED').branch, 'deliveryFailed')
  assert.equal(getOrderProgress('CANCELLED').branch, 'cancelled')
  assert.deepEqual(getOrderProgress('CASH_RECEIVED').steps, ['done', 'done', 'done'])
})

test('line totals accept Decimal strings', () => {
  assert.equal(lineTotal('150.50', 2), 301)
  assert.equal(lineTotal(null, 3), 0)
  assert.equal(lineTotal(10, undefined), 0)
})

test('localized item names fall back', () => {
  assert.equal(localizedItemName({ name: 'Rope', nameAr: 'حبل' }, 'ar'), 'حبل')
  assert.equal(localizedItemName({ name: 'Rope', nameAr: '' }, 'ar'), 'Rope')
  assert.equal(localizedItemName({ name: '', nameAr: 'حبل' }, 'en'), 'حبل')
  assert.equal(localizedItemName(null, 'en'), '')
})

test('parses delivery failure JSON and legacy strings', () => {
  assert.deepEqual(getDeliveryFailure({ reason: 'OTHER', notes: ' gate closed ', customerFault: false }), {
    reason: 'OTHER',
    notes: 'gate closed',
    customerFault: false,
    reportedAt: undefined,
  })
  assert.equal(getDeliveryFailure('{"reason":"CLIENT_REFUSED"}')?.reason, 'CLIENT_REFUSED')
  assert.equal(getDeliveryFailure('customer away')?.reason, 'customer away')
  assert.equal(getDeliveryFailure(null), null)
  assert.equal(getDeliveryFailure({}), null)
})

test('formats checkout addresses', () => {
  assert.deepEqual(
    formatShippingAddress({ fullName: 'منى', phone: '0100', street: 'شارع 9', city: 'المعادي', governorate: 'القاهرة', postalCode: '' }),
    { line: 'شارع 9، المعادي، القاهرة', recipientName: 'منى', recipientPhone: '0100' },
  )
  assert.deepEqual(formatShippingAddress('  12 Nile St '), { line: '12 Nile St' })
  assert.equal(formatShippingAddress({}), null)
  assert.equal(formatShippingAddress(null), null)
})

test('summarizes items', () => {
  const items = [
    { orderItem: { item: { name: 'A', nameAr: 'أ' } } },
    { orderItem: { item: { name: 'B' } } },
    { orderItem: { item: null } },
  ] as never
  assert.deepEqual(summarizeItems(items, 'ar'), { first: 'أ', others: 2 })
  assert.deepEqual(summarizeItems([], 'en'), { first: '', others: 0 })
})

test('resolves item image urls', () => {
  assert.equal(orderItemImageUrl('/uploads/a.jpg', 'https://api.x.com/api/v1'), 'https://api.x.com/uploads/a.jpg')
  assert.equal(orderItemImageUrl('https://cdn.x.com/a.jpg', 'https://api.x.com/api/v1'), 'https://cdn.x.com/a.jpg')
  assert.equal(orderItemImageUrl('', 'https://api.x.com/api/v1'), null)
})

test('hasBalanceDueAtDoor: true whenever the supplier still collects cash (DEPOSIT or a waived FULL order)', () => {
  assert.equal(hasBalanceDueAtDoor({ supplierView: { amountToCollectFromCustomer: 450 } } as never), true)
  assert.equal(hasBalanceDueAtDoor({ supplierView: { amountToCollectFromCustomer: 0 } } as never), false)
  assert.equal(hasBalanceDueAtDoor({ supplierView: null } as never), false)
  assert.equal(hasBalanceDueAtDoor(null), false)
})
