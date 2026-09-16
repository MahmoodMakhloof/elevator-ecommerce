import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ProjectBomItem, ProjectOrderDetail, ProjectOrderLine, TraderProject } from '../types/projects'
import {
  buildSupplierLines,
  canCancelProjectOrder,
  canReportDeliveryFailure,
  countProjectsByOrderStatus,
  enumLabel,
  filterProjects,
  formatAddress,
  getNextProjectOrderStatus,
  getProjectOrderProgress,
  humanizeEnum,
  isDeliveryFailureValid,
  localizedName,
  orderAmountOwed,
  orderAmountToCollect,
  paginate,
  parseDeliveryFailure,
  readableCancellationReason,
} from '../projects'

// Fixtures are partial API payloads.
function cast<T>(value: unknown): T {
  return value as T
}

const project = (name: string, orderNumber: string, status: string) =>
  cast<TraderProject>({ id: name, name, bomItems: [], createdAt: '', status: 'ORDERED', order: { id: orderNumber, orderNumber, status, total: 0, itemsCount: 0, items: [] } })

test('next status follows the backend transition map', () => {
  assert.equal(getNextProjectOrderStatus('PENDING'), 'CONFIRMED')
  assert.equal(getNextProjectOrderStatus('CONFIRMED'), 'SHIPPED')
  assert.equal(getNextProjectOrderStatus('PROCESSING'), 'SHIPPED')
  assert.equal(getNextProjectOrderStatus('SHIPPED'), 'DELIVERED')
  assert.equal(getNextProjectOrderStatus('DELIVERED'), null)
  assert.equal(getNextProjectOrderStatus('CANCELLED'), null)
  assert.equal(canCancelProjectOrder('SHIPPED'), true)
  assert.equal(canCancelProjectOrder('DELIVERED'), false)
  assert.equal(canReportDeliveryFailure('SHIPPED'), true)
  assert.equal(canReportDeliveryFailure('CONFIRMED'), false)
})

test('progress puts PROCESSING on the confirmed step and keeps cancelled reach', () => {
  assert.deepEqual(getProjectOrderProgress({ status: 'PROCESSING' }), { currentIndex: 1, cancelled: false })
  assert.deepEqual(getProjectOrderProgress({ status: 'DELIVERED' }), { currentIndex: 3, cancelled: false })
  assert.deepEqual(getProjectOrderProgress({ status: 'CANCELLED', shippedAt: 'x' }), { currentIndex: 2, cancelled: true })
})

test('delivery failure parses JSON and flattened strings', () => {
  assert.deepEqual(parseDeliveryFailure({ reason: 'WRONG_ADDRESS', notes: ' gate closed ' }), { code: 'WRONG_ADDRESS', notes: 'gate closed' })
  assert.deepEqual(parseDeliveryFailure('CUSTOMER_REFUSED — changed mind'), { code: 'CUSTOMER_REFUSED', notes: 'changed mind' })
  assert.deepEqual(parseDeliveryFailure('DAMAGED_ITEMS'), { code: 'DAMAGED_ITEMS', notes: '' })
  assert.deepEqual(parseDeliveryFailure('something odd'), { code: null, notes: 'something odd' })
  assert.equal(parseDeliveryFailure(null), null)
})

test('OTHER needs notes', () => {
  assert.equal(isDeliveryFailureValid('OTHER', '  '), false)
  assert.equal(isDeliveryFailureValid('OTHER', 'details'), true)
  assert.equal(isDeliveryFailureValid('WRONG_ADDRESS', ''), true)
  assert.equal(isDeliveryFailureValid('', ''), false)
})

test('cancellation reason hides backend defaults', () => {
  assert.equal(readableCancellationReason('Cancelled by trader'), null)
  assert.equal(readableCancellationReason('Delivery failed: OTHER — x'), null)
  assert.equal(readableCancellationReason(' خلص المخزون '), 'خلص المخزون')
})

test('money uses supplier fields and never the marked-up total', () => {
  const order = cast<ProjectOrderDetail>({ total: 9999, commissionAmount: 500, items: [{ id: 'a', quantity: 2, unitPrice: '100', totalPrice: '200' }, { id: 'b', quantity: 1, supplierPrice: 50 }] })
  assert.equal(orderAmountOwed(order), 250)
  assert.equal(orderAmountOwed({ ...order, supplierView: { amountOwedToSupplier: '240' } }), 240)
  assert.equal(orderAmountToCollect(order), null)
  assert.equal(orderAmountToCollect({ supplierView: { amountToCollectFromCustomer: 300 } }), 300)
})

test('supplier lines join BOM lines with priced order lines', () => {
  const rows = buildSupplierLines(
    cast<ProjectBomItem[]>([
      { id: 'bom1', quantity: 4, unit: 'PCS', category: 'DOOR', item: { id: 'i1', name: 'Door', nameAr: 'باب' } },
      { id: 'bom2', quantity: 1, unit: 'SET', itemId: 'i2' },
    ]),
    cast<ProjectOrderLine[]>([
      { id: 'l1', bomItemId: 'bom1', quantity: 4, unitPrice: 10, totalPrice: 40 },
      { id: 'l2', itemId: 'i2', quantity: 1, unitPrice: 5 },
      { id: 'l3', itemId: 'i3', quantity: 2, unitPrice: 7, item: { id: 'i3', name: 'Rope' } },
    ]),
  )
  assert.equal(rows.length, 3)
  assert.deepEqual([rows[0].unit, rows[0].unitPrice, rows[0].subtotal], ['PCS', 10, 40])
  assert.deepEqual([rows[1].unitPrice, rows[1].subtotal], [5, 5])
  assert.deepEqual([rows[2].key, rows[2].subtotal], ['l3', 14])
})

test('list counts, filters and paginates over the full set', () => {
  const list = [project('برج النيل', 'PO-1', 'PENDING'), project('Tower', 'PO-2', 'PROCESSING'), project('Mall', 'PO-3', 'CANCELLED')]
  const counts = countProjectsByOrderStatus(list)
  assert.equal(counts.all, 3)
  assert.equal(counts.CONFIRMED, 1)
  assert.equal(counts.CANCELLED, 1)
  assert.equal(filterProjects(list, { status: 'CONFIRMED', query: '' }).length, 1)
  assert.equal(filterProjects(list, { status: 'all', query: 'po-3' })[0].name, 'Mall')
  assert.equal(filterProjects(list, { status: 'all', query: 'النيل' }).length, 1)
  assert.deepEqual(paginate([1, 2, 3], 5, 2), { rows: [3], page: 2, totalPages: 2 })
})

test('labels never go blank', () => {
  assert.equal(enumLabel({ PCS: 'قطعة' }, 'PCS'), 'قطعة')
  assert.equal(enumLabel({}, 'SEMI_AUTOMATIC'), 'Semi automatic')
  assert.equal(humanizeEnum(''), '')
  assert.equal(localizedName({ name: 'Door', nameAr: '' }, 'ar'), 'Door')
  assert.equal(formatAddress({ street: 'ش 9', city: 'المعادي' }), 'ش 9، المعادي')
})
