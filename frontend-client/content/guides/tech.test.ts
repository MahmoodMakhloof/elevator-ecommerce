import { describe, expect, it } from 'vitest'
import { ALL_GUIDES } from './index'
import { GUIDE_TECH, SAFETY_GUIDE_SLUG, VISIT_CHECKLIST, VISIT_GUIDE_SLUG } from './tech'
import { CARD_SHEETS } from '../../lib/fault-codes/cards'

describe('«ترتيب الفحص للفني»', () => {
  const slugs = new Set(ALL_GUIDES.map((g) => g.slug))
  it('is there for every fault and symptom guide, and for real guides only', () => {
    for (const g of ALL_GUIDES.filter((x) => x.category !== 'foundational')) expect([g.slug, (GUIDE_TECH[g.slug] ?? []).length >= 4]).toEqual([g.slug, true])
    for (const s of [...Object.keys(GUIDE_TECH), SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG]) expect(slugs.has(s)).toBe(true)
  })
  it('never tells anyone to bridge a safety contact, and the visit ends with none left', () => {
    const all = [...Object.values(GUIDE_TECH).flat(), ...VISIT_CHECKLIST.flatMap((g) => g.items)]
    for (const x of all) expect(x).not.toMatch(/(^|\s)(اعمل|ركّب|ضع|وصّل) كوبري/)
    expect(VISIT_CHECKLIST.at(-1)!.items[0]).toContain('كوبري')
  })
  it('card sheets give no password', () => {
    expect(JSON.stringify(CARD_SHEETS)).not.toMatch(/1379|0005|PASSWORD/)
    for (const c of CARD_SHEETS) expect(new Set(c.sections.map((s) => s.id)).size).toBe(c.sections.length)
  })
})
