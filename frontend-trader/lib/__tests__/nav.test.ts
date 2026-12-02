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
