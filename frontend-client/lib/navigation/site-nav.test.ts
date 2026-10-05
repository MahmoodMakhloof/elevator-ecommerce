// lib/navigation/site-nav.test.ts
import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { MAIN_NAV, INTENT_TILES, UTILITY_LINKS, FOOTER_COLUMNS, PRIMARY_CTA, isLinkActive, isGroupActive, activeGroupId } from './site-nav'

const APP = path.resolve(__dirname, '../../app')
/** True when some page.tsx under app/ (route groups ignored) serves this pathname. */
function routeExists(href: string): boolean {
  const p = href.split(/[?#]/)[0].replace(/^\//, '')
  const candidates = [p, `(account)/${p}`].map((r) => path.join(APP, r, 'page.tsx'))
  return candidates.some(existsSync)
}
const all = [...MAIN_NAV.flatMap((g) => [{ href: g.href, label: g.label }, ...g.links]), ...INTENT_TILES, ...UTILITY_LINKS, ...FOOTER_COLUMNS.flatMap((c) => c.links), PRIMARY_CTA]

describe('site navigation', () => {
  it('has the six intent groups in order', () => {
    expect(MAIN_NAV.map((g) => g.id)).toEqual(['parts', 'install', 'maintenance', 'studio', 'business', 'knowledge'])
  })
  it('every link points at a real route', () => {
    const missing = all.filter((l) => !routeExists(l.href)).map((l) => l.href)
    expect(missing).toEqual([])
  })
  it('every label is bilingual', () => {
    for (const l of all) { expect(l.label.ar.trim()).not.toBe(''); expect(l.label.en.trim()).not.toBe('') }
  })
  it('Cabin Studio appears once in the main nav', () => {
    const hrefs = MAIN_NAV.flatMap((g) => [g.href, ...g.links.map((l) => l.href)])
    expect(hrefs.filter((h) => h === '/studio')).toHaveLength(1)
  })
  it('rewards is not in the main nav; uses canonical naming', () => {
    expect(MAIN_NAV.flatMap((g) => g.links).some((l) => l.href === '/rewards')).toBe(false)
    expect(MAIN_NAV[0].label.ar).toBe('قطع الغيار')
    expect(JSON.stringify(MAIN_NAV)).not.toContain('المنتجات')
  })
  it('footer has four columns', () => expect(FOOTER_COLUMNS).toHaveLength(4))
})

describe('isLinkActive', () => {
  it.each([
    ['/items', '/items', true],
    ['/items', '/items/42', true],
    ['/items', '/itemsX', false],
    ['/items', '/', false],
    ['/', '/', true],
    ['/', '/items', false],
    ['/services', '/services/maintenance', true],
    ['/services/maintenance', '/services/maintenance-x', false],
    // query links never activate by path (documented in site-nav.ts)
    ['/services/book?type=REPAIR', '/services/book', false],
    ['/services/book?type=REPAIR', '/services/book/x', false],
  ])('%s on %s → %s', (href, pathname, want) => {
    expect(isLinkActive(href, pathname)).toBe(want)
  })
})

describe('active main-nav group', () => {
  it.each([
    ['/categories', 'parts'],
    ['/categories/motors', 'parts'],
    ['/items', 'parts'],
    ['/items/abc-123', 'parts'],
    ['/brands', 'parts'],
    ['/prices', 'parts'],
    ['/itemsX', null],
    ['/services/installation', 'install'],
    ['/elevator-price-calculator', 'install'],
    ['/projects-gallery', 'install'],
    ['/services/maintenance', 'maintenance'],
    // the inspection CTA and the repair deep link share this path: no section owns it
    ['/services/book', null],
    // the Knowledge landing page wins over Maintenance's guides link
    ['/guides', 'knowledge'],
    ['/guides/door-sensor', 'knowledge'],
    ['/blog/some-post', 'knowledge'],
    ['/studio', 'studio'],
    ['/projects/new', 'business'],
    ['/how-it-works', 'business'],
    ['/projects', null],
    ['/', null],
    ['/help', null],
  ])('%s → %s', (pathname, want) => {
    expect(activeGroupId(pathname)).toBe(want)
  })
  it('at most one group is active on any nav path', () => {
    const paths = MAIN_NAV.flatMap((g) => [g.href, ...g.links.map((l) => l.href)])
    for (const p of [...paths, '/items/1', '/guides/x']) {
      expect(MAIN_NAV.filter((g) => isGroupActive(g, p)).length).toBeLessThanOrEqual(1)
    }
  })
})
