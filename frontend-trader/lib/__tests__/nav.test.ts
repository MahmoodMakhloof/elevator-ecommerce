import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getNavigation, isNavItemActive } from '../../components/shell/nav-config'
import { ar } from '../i18n/messages/ar'

test('Home is active only on /dashboard itself', () => {
  const home = getNavigation('TRADER', ar).find((i) => i.key === 'home')!
  assert.equal(isNavItemActive(home, '/dashboard'), true)
  assert.equal(isNavItemActive(home, '/dashboard/listings'), false)
})

test('section items match their sub-pages and legacy routes', () => {
  const nav = getNavigation('TRADER', ar)
  const orders = nav.find((i) => i.key === 'orders')!
  assert.equal(isNavItemActive(orders, '/dashboard/orders/abc'), true)
  assert.equal(isNavItemActive(orders, '/dashboard/sub-orders/abc'), true)
  assert.equal(isNavItemActive(orders, '/dashboard/ordersx'), false)
})

test('each audience gets its own pages', () => {
  const trader = getNavigation('TRADER', ar).map((i) => i.key)
  const cabin = getNavigation('CABIN_MANUFACTURER', ar).map((i) => i.key)
  assert.ok(trader.includes('listings') && !trader.includes('cabin-orders'))
  assert.ok(cabin.includes('cabin-orders') && !cabin.includes('listings'))
  for (const k of ['home', 'inbox', 'team', 'balance', 'support', 'settings']) {
    assert.ok(trader.includes(k) && cabin.includes(k))
  }
})

test('a section closed for the pilot disappears from the menu and its pages are blocked', async () => {
  const { isBlockedForRole } = await import('../../components/shell/nav-config')
  const { parsePilot, OPEN_PILOT } = await import('../pilot')
  const closed = parsePilot({ hiddenSections: ['store', 'tenders', 'nonsense'] })
  const keys = getNavigation('TRADER', ar, 'OWNER', false, closed).map((i) => i.key)
  for (const k of ['listings', 'item-requests', 'tenders']) assert.ok(!keys.includes(k), k)
  // Orders already placed stay reachable: the supplier still ships / refunds them.
  for (const k of ['orders', 'returns', 'home', 'inbox', 'market', 'used', 'balance', 'settings']) assert.ok(keys.includes(k), k)
  assert.equal(isBlockedForRole('/dashboard/orders/abc', 'TRADER', ar, 'OWNER', false, closed), false)
  assert.equal(isBlockedForRole('/dashboard/listings', 'TRADER', ar, 'OWNER', false, closed), true)
  assert.equal(isBlockedForRole('/dashboard/market', 'TRADER', ar, 'OWNER', false, closed), false)
  // Open scope, no scope, or an unreadable answer: nothing is closed (fail open).
  assert.equal(getNavigation('TRADER', ar, 'OWNER', false, OPEN_PILOT).length, getNavigation('TRADER', ar).length)
  assert.deepEqual(parsePilot(null), OPEN_PILOT)
  assert.deepEqual(parsePilot({ hiddenSections: 'x' }), OPEN_PILOT)
})

test('the cabin factory menu follows the studio section, but cabin orders (deposits held) stay', () => {
  const closed = { hiddenSections: ['studio' as const] }
  const keys = getNavigation('CABIN_MANUFACTURER', ar, 'OWNER', false, closed).map((i) => i.key)
  assert.ok(keys.includes('cabin-orders') && !keys.includes('cabin-catalog') && keys.includes('settings'))
})
