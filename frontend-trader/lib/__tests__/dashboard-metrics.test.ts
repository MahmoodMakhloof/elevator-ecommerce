import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSalesSeries,
  lowStockListings,
  nearestDeadline,
  priceBookCompleteness,
  summarizeSupplierOrders,
  supplierAmount,
  topProducts,
  type HomeSubOrder,
} from '../dashboard-metrics'

const now = new Date('2026-09-16T12:00:00Z')
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString()

const item = (itemId: string, qty: number, supplierPrice: number) => ({
  orderItem: { itemId, quantity: qty, internalSupplierPrice: String(supplierPrice), item: { id: itemId, name: itemId, nameAr: null } },
})

test('sales use the supplier price, never the customer total', () => {
  const so = { id: '1', status: 'DELIVERED', internalPrice: '800.0000', total: '1000', createdAt: daysAgo(3) } as HomeSubOrder
  assert.equal(supplierAmount(so), 800)
  const fromItems = { id: '2', status: 'DELIVERED', internalPrice: null, createdAt: daysAgo(3), subOrderItems: [item('a', 2, 50)] } as HomeSubOrder
  assert.equal(supplierAmount(fromItems), 100)
})

test('summary counts, oldest-first queue and period filter', () => {
  const orders: HomeSubOrder[] = [
    { id: 'new', status: 'ASSIGNED', createdAt: daysAgo(1), assignedAt: daysAgo(1) },
    { id: 'old', status: 'ASSIGNED', createdAt: daysAgo(4), assignedAt: daysAgo(4) },
    { id: 'ship', status: 'SHIPPED', createdAt: daysAgo(2) },
    { id: 'd-in', status: 'DELIVERED', internalPrice: 100, createdAt: daysAgo(40), deliveredAt: daysAgo(2) },
    { id: 'd-cash', status: 'CASH_RECEIVED', internalPrice: 50, createdAt: daysAgo(5), deliveredAt: daysAgo(5) },
    { id: 'd-out', status: 'DELIVERED', internalPrice: 999, createdAt: daysAgo(60), deliveredAt: daysAgo(45) },
  ]
  const s = summarizeSupplierOrders(orders, 30, now)
  assert.deepEqual(s.toShip.map((o) => o.id), ['old', 'new'])
  assert.equal(s.inDeliveryCount, 1)
  assert.deepEqual(s.delivered.map((o) => o.id).sort(), ['d-cash', 'd-in'])
  assert.equal(s.sales, 150)
})

test('sales series is continuous and buckets delivered sales', () => {
  const delivered: HomeSubOrder[] = [
    { id: 'a', status: 'DELIVERED', internalPrice: 10, createdAt: daysAgo(1), deliveredAt: daysAgo(1) },
    { id: 'b', status: 'DELIVERED', internalPrice: 5, createdAt: daysAgo(1), deliveredAt: daysAgo(1) },
  ]
  const { granularity, points } = buildSalesSeries(delivered, 7, now)
  assert.equal(granularity, 'day')
  assert.ok(points.length >= 7 && points.length <= 9)
  assert.equal(points.reduce((t, p) => t + p.amount, 0), 15)
  assert.equal(points.reduce((t, p) => t + p.orders, 0), 2)
  assert.equal(buildSalesSeries([], 90, now).granularity, 'week')
  assert.equal(buildSalesSeries([], 365, now).granularity, 'month')
})

test('top products rank by supplier sales value', () => {
  const delivered: HomeSubOrder[] = [
    { id: '1', status: 'DELIVERED', createdAt: daysAgo(1), subOrderItems: [item('a', 1, 100), item('b', 10, 5)] },
    { id: '2', status: 'DELIVERED', createdAt: daysAgo(1), subOrderItems: [item('b', 10, 5)] },
  ]
  const top = topProducts(delivered)
  assert.deepEqual(top.map((p) => [p.itemId, p.amount, p.quantity]), [['b', 100, 20], ['a', 100, 1]])
})

test('low stock: live listings out of stock or under minimum', () => {
  const rows = lowStockListings([
    { id: 'ok', stock: 50, status: 'ACTIVE', item: { minStock: 10 } },
    { id: 'low', stock: 3, status: 'ACTIVE', item: { minStock: 10 } },
    { id: 'zero', stock: 0, status: 'ACTIVE', item: { minStock: 0 } },
    { id: 'paused', stock: 0, status: 'INACTIVE', item: { minStock: 10 } },
  ])
  assert.deepEqual(rows.map((r) => r.id), ['zero', 'low'])
})

test('nearest deadline and price book completeness', () => {
  assert.equal(nearestDeadline([{ respondBy: daysAgo(-2) }, { respondBy: daysAgo(-1) }, { respondBy: null }]), daysAgo(-1))
  assert.equal(nearestDeadline([]), null)
  assert.deepEqual(
    priceBookCompleteness({ groups: [{ pricedCount: 2, totalCount: 4 }, { pricedCount: 1, totalCount: 1 }] }),
    { priced: 3, total: 5 },
  )
  assert.deepEqual(priceBookCompleteness(null), { priced: 0, total: 0 })
})
