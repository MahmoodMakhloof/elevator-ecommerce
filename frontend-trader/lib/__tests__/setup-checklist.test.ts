import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setupSteps } from '../setup-steps'
import { navCounts } from '../nav-counts'
import { isManagedMarket } from '../market-mode'

const full = { companyName: 'ABC', phone: '010', taxId: '1', address: 'x', pickupSectionId: 's' }

test('a brand-new account has every step open', () => {
  const steps = setupSteps({ profile: { companyName: 'ABC' }, products: 0, whatsappLinked: false }, false)
  assert.deepEqual(steps.map((s) => s.done), [false, false, false, false])
})

test('steps tick from existing data and the WhatsApp step is left out when unavailable', () => {
  const steps = setupSteps({ profile: full, products: 3, whatsappLinked: null }, false)
  assert.deepEqual(steps.map((s) => [s.key, s.done]), [['company', true], ['address', true], ['products', true]])
})

test('a factory prices cabins, not listings', () => {
  const steps = setupSteps({ profile: full, products: 0, whatsappLinked: true }, true)
  assert.equal(steps.find((s) => s.key === 'products')!.href, '/dashboard/cabin-catalog')
})

test('menu counts drop zero and unknown values', () => {
  const home = { filters: { all: 5, awaitingPrice: 2, partRequests: null, storeOrders: 0, tenders: null, cabinOrders: null }, byKind: {} }
  assert.deepEqual(navCounts(home), { inbox: 5, market: 2 })
  assert.deepEqual(navCounts(null), {})
})

test('managed market mode is parsed from the site-config JSON string', () => {
  assert.equal(isManagedMarket({ market: { mode: '{"EG":"MANAGED"}' } }), true)
  assert.equal(isManagedMarket({ market: { mode: '{"EG":"OPEN"}' } }), false)
  assert.equal(isManagedMarket({ market: { mode: 'not json' } }), false)
  assert.equal(isManagedMarket(null), false)
})
