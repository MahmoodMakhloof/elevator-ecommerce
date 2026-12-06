import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickActiveBusiness, portalRoleFor } from '../member-access'
import type { MemberBusiness } from '../types/business'

const m = (id: string, over: Partial<MemberBusiness> = {}): MemberBusiness => ({
  id,
  companyName: id,
  logo: null,
  role: 'SALES',
  via: 'MEMBER',
  capabilities: { supplier: true, cabinManufacturer: false },
  ...over,
})

test('no membership: no active business', () => {
  assert.equal(pickActiveBusiness([], 'x'), null)
})

test('defaults to the most recent membership (first in the list)', () => {
  assert.equal(pickActiveBusiness([m('new'), m('old')], null)?.id, 'new')
})

test('keeps a stored choice only while it is still a membership', () => {
  assert.equal(pickActiveBusiness([m('new'), m('old')], 'old')?.id, 'old')
  assert.equal(pickActiveBusiness([m('new'), m('old')], 'removed')?.id, 'new')
})

test('owners keep their own audience whatever they are a member of', () => {
  assert.equal(portalRoleFor('TRADER', null), 'TRADER')
  assert.equal(portalRoleFor('CABIN_MANUFACTURER', m('x')), 'CABIN_MANUFACTURER')
})

test('a member sees the audience of the business they act for', () => {
  assert.equal(portalRoleFor('CUSTOMER', m('s')), 'TRADER')
  assert.equal(portalRoleFor('CUSTOMER', m('f', { capabilities: { supplier: false, cabinManufacturer: true } })), 'CABIN_MANUFACTURER')
  assert.equal(portalRoleFor('CUSTOMER', m('both', { capabilities: { supplier: true, cabinManufacturer: true } })), 'TRADER')
})

test('a customer without a membership (or an admin) is not admitted', () => {
  assert.equal(portalRoleFor('CUSTOMER', null), null)
  assert.equal(portalRoleFor('ADMIN', null), null)
})
