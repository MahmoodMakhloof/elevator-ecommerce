import { describe, it, expect } from 'vitest'
import { ALL_GUIDES } from './index'
import { GUIDE_QUICK, GUIDE_SYNONYM_GROUPS } from './quick'
import { GUIDE_TOPICS } from './types'
import { OWNER_SLUGS, searchGuides } from './hub'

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

  it('what is offered to an owner is never work for a technician only', () => {
    for (const slug of OWNER_SLUGS) expect(`${slug}: ${GUIDE_QUICK[slug]?.audience}`).not.toBe(`${slug}: technician`)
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
  it('returns nothing for an empty query', () => {
    expect(searchGuides(ALL_GUIDES, '   ')).toEqual([])
  })
  it('synonym groups have no empty members', () => {
    for (const grp of GUIDE_SYNONYM_GROUPS) for (const m of grp) expect(m.trim().length).toBeGreaterThan(0)
  })
})
