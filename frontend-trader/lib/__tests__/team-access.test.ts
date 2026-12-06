import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canEditProfile, canSeeMoney, canSeeNav, canSeeWork, isOwnerOnlyPath } from '../team-access'
import { getNavigation } from '../../components/shell/nav-config'
import { ar } from '../i18n/messages/ar'

test('roles match the app tabs: SALES no money/team, ACCOUNTS no work/team', () => {
  assert.equal(canSeeNav('OWNER', 'balance'), true)
  assert.equal(canSeeNav('OWNER', 'team'), true)
  assert.equal(canSeeNav('SALES', 'listings'), true)
  assert.equal(canSeeNav('SALES', 'balance'), false)
  assert.equal(canSeeNav('SALES', 'team'), false)
  assert.equal(canSeeNav('ACCOUNTS', 'balance'), true)
  assert.equal(canSeeNav('ACCOUNTS', 'market'), false)
  assert.equal(canSeeNav('ACCOUNTS', 'team'), false)
  assert.equal(canSeeNav('ACCOUNTS', 'inbox'), true)
})

test('default deny: unknown key is owner-only, no role sees only shared pages', () => {
  assert.equal(canSeeNav('SALES', 'something-new'), false)
  assert.equal(canSeeNav('OWNER', 'something-new'), true)
  assert.equal(canSeeNav(null, 'inbox'), true)
  assert.equal(canSeeNav(null, 'balance'), false)
})

test('helpers', () => {
  assert.equal(canSeeMoney('ACCOUNTS'), true)
  assert.equal(canSeeMoney('SALES'), false)
  assert.equal(canSeeWork('SALES'), true)
  assert.equal(canEditProfile('SALES'), false)
  assert.equal(canEditProfile('OWNER'), true)
})

test('navigation is trimmed by the team role', () => {
  const owner = getNavigation('TRADER', ar).map((i) => i.key)
  const sales = getNavigation('TRADER', ar, 'SALES').map((i) => i.key)
  const accounts = getNavigation('TRADER', ar, 'ACCOUNTS').map((i) => i.key)
  assert.ok(owner.includes('balance') && owner.includes('team'))
  assert.ok(sales.includes('orders') && !sales.includes('balance') && !sales.includes('team'))
  assert.ok(accounts.includes('balance') && !accounts.includes('orders') && !accounts.includes('listings'))
  const factoryAccounts = getNavigation('CABIN_MANUFACTURER', ar, 'ACCOUNTS').map((i) => i.key)
  assert.ok(!factoryAccounts.includes('cabin-orders') && factoryAccounts.includes('balance'))
})

test('members never see used market, tenders or settings; owners keep them', () => {
  assert.equal(canSeeNav('SALES', 'used', true), false)
  assert.equal(canSeeNav('SALES', 'tenders', true), false)
  assert.equal(canSeeNav('ACCOUNTS', 'settings', true), false)
  assert.equal(canSeeNav('SALES', 'listings', true), true)
  assert.equal(canSeeNav('OWNER', 'used'), true)
})

test('owner-only pages inside visible sections', () => {
  assert.equal(isOwnerOnlyPath('/dashboard/market/settings'), true)
  assert.equal(isOwnerOnlyPath('/dashboard/market/plan'), true)
  assert.equal(isOwnerOnlyPath('/dashboard/settings'), true)
  assert.equal(isOwnerOnlyPath('/dashboard/market/abc'), false)
  assert.equal(isOwnerOnlyPath('/dashboard/settings-x'), false)
})
