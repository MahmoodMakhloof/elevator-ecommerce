import { sortCategoriesParentFirst, validateRows } from '../prisma/seed-catalog'
import type { CategoryRow, ProductRow } from '../prisma/seed-catalog'

const cat = (slug: string, parentSlug: string): CategoryRow => ({
  slug, name: slug, nameAr: slug, description: '', descriptionAr: '',
  parentSlug, level: parentSlug ? 2 : 1, order: 0, image: '', sourcePath: slug,
})

const prod = (slug: string, categorySlug: string): ProductRow => ({
  slug, sku: '', sourceUrl: '', sourceProductId: '', name: `n-${slug}`, nameAr: `ن-${slug}`,
  description: 'd', descriptionAr: 'د', brand: '', categorySlug, familySlug: 'f',
  specifications: '{}', images: '[]', metaTitle: '', metaTitleAr: '',
  metaDescription: '', metaDescriptionAr: '', keywords: '',
  scrapedPriceEGP: '', sourceStock: '', scrapedAt: '2026-07-20',
})

describe('seed-catalog', () => {
  it('orders parents before their children', () => {
    const sorted = sortCategoriesParentFirst([cat('child', 'parent'), cat('parent', '')])
    expect(sorted.map((c) => c.slug)).toEqual(['parent', 'child'])
  })

  it('throws when a category cycle makes ordering impossible', () => {
    expect(() => sortCategoriesParentFirst([cat('a', 'b'), cat('b', 'a')])).toThrow(/cycle/i)
  })

  it('rejects a product referencing an unknown category', () => {
    const errors = validateRows([cat('parent', '')], [prod('p1', 'ghost')])
    expect(errors).toContainEqual(expect.stringMatching(/unknown category.*ghost/i))
  })

  it('rejects duplicate product slugs', () => {
    const errors = validateRows([cat('parent', '')], [prod('dup', 'parent'), prod('dup', 'parent')])
    expect(errors).toContainEqual(expect.stringMatching(/duplicate product slug.*dup/i))
  })

  it('rejects a product with a blank name', () => {
    const errors = validateRows([cat('parent', '')], [{ ...prod('p1', 'parent'), name: '', nameAr: '' }])
    expect(errors).toContainEqual(expect.stringMatching(/missing.*name/i))
  })

  it('accepts a valid pair of sheets', () => {
    expect(validateRows([cat('parent', '')], [prod('p1', 'parent')])).toEqual([])
  })
})
