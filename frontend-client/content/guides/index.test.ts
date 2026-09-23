import { describe, it, expect } from 'vitest'
import { ALL_GUIDES, guideBySlug, guidesByCategory } from './index'
import { validateGuides, STEP_KEYS, GUIDE_ZONES } from './types'

describe('guides registry', () => {
  it('passes all invariants', () => {
    expect(() => validateGuides(ALL_GUIDES)).not.toThrow()
  })
  it('has unique slugs', () => {
    const slugs = ALL_GUIDES.map((g) => g.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })
  it('every fault/symptom guide has the 5 steps in order', () => {
    for (const g of ALL_GUIDES.filter((x) => x.category !== 'foundational'))
      expect(g.steps.map((s) => s.key)).toEqual([...STEP_KEYS])
  })
  it('lookup helpers work', () => {
    if (ALL_GUIDES.length) {
      const first = ALL_GUIDES[0]
      expect(guideBySlug(first.slug)).toBe(first)
      expect(guidesByCategory(first.category)).toContain(first)
    }
    expect(guideBySlug('nonexistent-xyz')).toBeUndefined()
  })
})

describe('reviewed safety content', () => {
  it('keeps all public guide URLs and has scoped sources and reader guidance', () => {
    expect(ALL_GUIDES).toHaveLength(26)
    for (const guide of ALL_GUIDES) {
      expect(guide.ownerActions.length).toBeGreaterThan(0)
      expect(guide.stopConditions.length).toBeGreaterThan(0)
      expect(guide.sources.every(s => new URL(s.url).protocol === 'https:' && s.scope.length > 10)).toBe(true)
      for (const slug of guide.relatedGuides ?? []) expect(guideBySlug(slug)).toBeDefined()
    }
  })
  it('rejects dangling references and unreviewed guides', () => {
    const first = ALL_GUIDES[0]
    expect(() => validateGuides([{ ...first, relatedGuides: ['missing'] }])).toThrow('unknown related guide')
    expect(() => validateGuides([{ ...first, sources: [] }])).toThrow('scoped HTTPS sources')
    expect(() => validateGuides([{ ...first, zone: 'attic' as never }])).toThrow('invalid zone')
  })
  it('places every guide in a real elevator zone', () => {
    for (const guide of ALL_GUIDES)
      expect(GUIDE_ZONES, guide.slug).toContain(guide.zone)
    // The zone drives the location diagram, so the component-level guides must
    // not all collapse into the catch-all "system" view.
    const specific = ALL_GUIDES.filter((g) => g.zone !== 'system')
    expect(specific.length).toBeGreaterThan(ALL_GUIDES.length / 2)
    expect(guideBySlug('أقفال-الأبواب')?.zone).toBe('landing')
    expect(guideBySlug('محرك-المصعد')?.zone).toBe('machine')
    expect(guideBySlug('كارتة-التشغيل')?.zone).toBe('controller')
  })
  it('preserves critical corrections in the actual repair and emergency sections', () => {
    const step = (slug: string, key: string) => JSON.stringify(guideBySlug(slug)?.steps.find(s => s.key === key))
    expect(step('أقفال-الأبواب', 'repair')).toContain('سالب المقوّم ليس بديلاً')
    expect(step('كارتة-التشغيل', 'isolate')).toContain('ولا توصل COM')
    expect(step('فرامل-المصعد', 'repair')).toContain('لا تفتح الفرامل يدوياً')
    expect(step('الجير-بوكس', 'repair')).toContain('لا تستخدم البنزين')
    expect(step('المصعد-يقف-بين-الأدوار', 'identify')).toContain('ابدأ بالتواصل مع الركاب')
    expect(step('محرك-المصعد', 'isolate')).toContain('لا يغني عن اختبار العزل')
  })
})
