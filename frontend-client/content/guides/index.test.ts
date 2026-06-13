import { describe, it, expect } from 'vitest'
import { ALL_GUIDES, guideBySlug, guidesByCategory } from './index'
import { validateGuides, STEP_KEYS } from './types'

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
