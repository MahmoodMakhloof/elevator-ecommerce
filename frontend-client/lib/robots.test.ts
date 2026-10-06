import { describe, it, expect } from 'vitest'
import robots from '@/app/robots'

const rules = robots().rules
const rule = Array.isArray(rules) ? rules[0] : rules
const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v])
const allow = list(rule.allow)
const disallow = list(rule.disallow)

/** RFC 9309 / Google matching: prefix match, `*` wildcard, `$` end anchor. */
const matches = (pattern: string, path: string) => {
  const anchored = pattern.endsWith('$')
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split('*')
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${body}${anchored ? '$' : ''}`).test(path)
}

/** Longest matching rule wins; on a tie Allow wins (RFC 9309 §2.2.2). */
const crawlable = (path: string) => {
  const best = (ps: string[]) => Math.max(-1, ...ps.filter((p) => matches(p, path)).map((p) => p.length))
  return best(allow) >= best(disallow)
}

describe('robots.txt rules', () => {
  it('keeps the public projects gallery crawlable', () => {
    expect(crawlable('/projects-gallery')).toBe(true)
    expect(crawlable('/projects-gallery/some-project')).toBe(true)
  })
  it('blocks the account projects list and detail pages', () => {
    expect(crawlable('/projects')).toBe(false)
    expect(crawlable('/projects/')).toBe(false)
    expect(crawlable('/projects/123')).toBe(false)
    expect(crawlable('/projects/new')).toBe(false)
  })
  it('still blocks other account areas and keeps the catalogue open', () => {
    for (const p of ['/orders', '/orders/9', '/project-orders', '/cart', '/checkout', '/account', '/admin'])
      expect(crawlable(p), p).toBe(false)
    for (const p of ['/', '/items', '/categories/doors', '/services', '/blog/x']) expect(crawlable(p), p).toBe(true)
  })
  it('points at the sitemap', () => {
    expect(robots().sitemap).toBe('https://montralift.com/sitemap.xml')
  })
})
