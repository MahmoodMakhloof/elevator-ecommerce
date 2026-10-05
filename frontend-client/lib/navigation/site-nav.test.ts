// lib/navigation/site-nav.test.ts
import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { MAIN_NAV, INTENT_TILES, UTILITY_LINKS, FOOTER_COLUMNS, PRIMARY_CTA } from './site-nav'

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
