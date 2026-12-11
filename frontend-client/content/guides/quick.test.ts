import { describe, it, expect } from 'vitest'
import { ALL_GUIDES } from './index'
import { GUIDE_QUICK, GUIDE_SYNONYM_GROUPS } from './quick'
import { GUIDE_TOPICS } from './types'
import { filterGuides, highlightParts, matchReason, searchGuides } from './hub'

describe('«الدليل السريع»', () => {
  it('every guide has a quick layer and every quick entry is a real guide', () => {
    const slugs = new Set(ALL_GUIDES.map((g) => g.slug))
    for (const g of ALL_GUIDES) expect(GUIDE_QUICK[g.slug]).toBeTruthy()
    for (const k of Object.keys(GUIDE_QUICK)) expect(slugs.has(k)).toBe(true)
  })

  it('has a valid topic, a one-liner, owner checks and a technician stop line for every guide', () => {
    for (const g of ALL_GUIDES) {
      const q = GUIDE_QUICK[g.slug]
      expect((GUIDE_TOPICS as readonly string[]).includes(q.topic)).toBe(true)
      expect(q.oneLineAr.length).toBeGreaterThan(15)
      expect(q.ownerChecks.length).toBeGreaterThan(0)
      expect(q.techOnly.length).toBeGreaterThan(0)
      expect(q.synonyms.length).toBeGreaterThan(0)
    }
  })

  it('lists likely causes for every fault and symptom guide', () => {
    for (const g of ALL_GUIDES.filter((x) => x.category !== 'foundational')) expect(GUIDE_QUICK[g.slug].causes.length).toBeGreaterThanOrEqual(3)
  })

  it('never tells an owner to open, enter, reset, bridge or move anything', () => {
    // Only the part BEFORE a negation counts: «لا تفتح لوحة التحكم» is the safe form of the rule.
    const forbidden = ['ادخل', 'افصل', 'ريست', 'جسر', 'جسّر', 'أعد ضبط', 'اعد ضبط', 'افتح لوحة', 'افتح الغطاء', 'فك ', 'حرّك', 'شغّل القاطع', 'أعد تشغيل']
    for (const g of ALL_GUIDES) {
      for (const item of GUIDE_QUICK[g.slug].ownerChecks) {
        const positive = item.split(/لا /)[0]
        for (const w of forbidden) expect(`${g.slug}: ${positive.includes(w) ? w : ''}`).toBe(`${g.slug}: `)
      }
    }
  })

  it('technician-only guides are not presented to owners', () => {
    const owner = filterGuides(ALL_GUIDES, { audience: 'owner' }).map((g) => g.slug)
    expect(owner).toContain('المصعد-لا-يتحرك')
    expect(owner).not.toContain('الانفرتر')
    expect(filterGuides(ALL_GUIDES, { topic: 'doors' }).every((g) => GUIDE_QUICK[g.slug].topic === 'doors')).toBe(true)
  })
})

describe('guide search', () => {
  const first = (q: string) => searchGuides(ALL_GUIDES, q)[0]?.slug
  it('finds symptom guides by the words people use', () => {
    expect(first('مش بيتحرك')).toBe('المصعد-لا-يتحرك')
    expect(first('محبوس')).toBe('المصعد-يقف-بين-الأدوار')
    expect(first('دوشة')).toBe('المصعد-يصدر-صوت-عالي')
    expect(first('بيرتعش')).toBe('المصعد-يهتز')
    expect(first('الباب مش بيقفل')).toBe('أبواب-المصعد-لا-تغلق')
  })
  it('folds hamza and ta marbuta spellings', () => {
    expect(searchGuides(ALL_GUIDES, 'اوفرلود').map((g) => g.slug)).toContain('الأوفرلود')
    expect(searchGuides(ALL_GUIDES, 'كارته').map((g) => g.slug)).toContain('كارتة-التشغيل')
  })
  it('returns nothing for an empty query and explains a match', () => {
    expect(searchGuides(ALL_GUIDES, '   ')).toEqual([])
    const g = ALL_GUIDES.find((x) => x.slug === 'المصعد-يقف-بين-الأدوار')!
    expect(matchReason(g, 'محبوس')).toBeTruthy()
  })
  it('highlights matching words only', () => {
    const parts = highlightParts('الباب بيرجع يفتح قبل الغلق', 'يفتح')
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(['يفتح'])
    expect(highlightParts('نص', '').every((p) => !p.hit)).toBe(true)
  })
  it('synonym groups have no empty members', () => {
    for (const grp of GUIDE_SYNONYM_GROUPS) for (const m of grp) expect(m.trim().length).toBeGreaterThan(0)
  })
})
