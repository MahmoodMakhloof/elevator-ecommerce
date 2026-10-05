import { describe, it, expect } from 'vitest'
import { ACCOUNT_NAV, activeAccountItem, shouldShowAccountShell } from './account-nav'

describe('account nav', () => {
  it('has the nine hub items in order', () => {
    expect(ACCOUNT_NAV.map((i) => i.id)).toEqual(['overview', 'orders', 'projects', 'designs', 'services', 'wallet', 'favorites', 'support', 'profile'])
  })
  it('orders tabs cover parts, cabins, projects, returns', () => {
    expect(ACCOUNT_NAV[1].tabs!.map((t) => t.href)).toEqual(['/orders', '/cabin-orders', '/project-orders', '/returns'])
  })
  it.each([
    ['/orders/abc', 'orders'], ['/cabin-orders', 'orders'], ['/returns/1', 'orders'], ['/maintenance', 'services'],
    ['/rewards', 'wallet'], ['/account', 'overview'], ['/projects/9', 'projects'],
  ])('%s → %s', (p, id) => expect(activeAccountItem(p)?.id).toBe(id))
  it('hides the shell for logged-out visitors and for flow pages', () => {
    expect(shouldShowAccountShell('/favorites', false)).toBe(false)
    expect(shouldShowAccountShell('/rewards', false)).toBe(false)
    expect(shouldShowAccountShell('/projects/new', true)).toBe(false)
    expect(shouldShowAccountShell('/returns/new/123', true)).toBe(false)
    expect(shouldShowAccountShell('/support/new', true)).toBe(false)
    expect(shouldShowAccountShell('/orders', true)).toBe(true)
    expect(shouldShowAccountShell('/orders/1/invoice', true)).toBe(false)
  })
})
