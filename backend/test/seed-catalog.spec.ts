import { resolveImageUrl, sortCategoriesParentFirst, validateRows } from '../prisma/seed-catalog'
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

  it('rejects two rows that collide on (name, category) case-insensitively', () => {
    const rowA = { ...prod('a1', 'parent'), name: 'Guide Rail 16mm' }
    const rowB = { ...prod('a2', 'parent'), name: '  guide rail 16MM  ' }
    const errors = validateRows([cat('parent', '')], [rowA, rowB])
    expect(errors).toContainEqual(expect.stringMatching(/duplicate product name\+category/i))
  })

  it('does not flag rows with the same name in different categories', () => {
    const rowA = { ...prod('b1', 'parent'), name: 'Guide Rail 16mm' }
    const rowB = { ...prod('b2', 'other'), name: 'Guide Rail 16mm' }
    const errors = validateRows([cat('parent', ''), cat('other', '')], [rowA, rowB])
    expect(errors).not.toContainEqual(expect.stringMatching(/duplicate product name\+category/i))
  })
})

describe('assertSafeToWipe', () => {
  const makePrisma = (counts: { orderItem: number; supplierListing: number; favorite: number }) => ({
    orderItem: { count: jest.fn().mockResolvedValue(counts.orderItem) },
    supplierListing: { count: jest.fn().mockResolvedValue(counts.supplierListing) },
    favorite: { count: jest.fn().mockResolvedValue(counts.favorite) },
  })

  it('refuses a wipe when favorites reference existing items, even with no orders or listings', async () => {
    const { assertSafeToWipe } = await import('../prisma/seed-catalog')
    const prisma = makePrisma({ orderItem: 0, supplierListing: 0, favorite: 3 })
    await expect(assertSafeToWipe(prisma as never)).rejects.toThrow(/favorites/i)
  })

  it('allows a wipe when order items, supplier listings, and favorites are all empty', async () => {
    const { assertSafeToWipe } = await import('../prisma/seed-catalog')
    const prisma = makePrisma({ orderItem: 0, supplierListing: 0, favorite: 0 })
    await expect(assertSafeToWipe(prisma as never)).resolves.toBeUndefined()
  })

  describe('resolveImageUrl', () => {
    it('joins a relative workbook path onto the base url', () => {
      expect(resolveImageUrl('media/products/x/ab12.webp', '/uploads/catalog'))
        .toBe('/uploads/catalog/media/products/x/ab12.webp')
    })

    it('does not produce a double slash when base ends or path starts with one', () => {
      expect(resolveImageUrl('/media/x.webp', '/uploads/catalog/')).toBe('/uploads/catalog/media/x.webp')
    })

    it('leaves absolute urls untouched', () => {
      expect(resolveImageUrl('https://cdn.example/x.webp', '/uploads/catalog'))
        .toBe('https://cdn.example/x.webp')
    })

    it('is idempotent — an already-prefixed path is not prefixed twice', () => {
      const once = resolveImageUrl('media/x.webp', '/uploads/catalog')
      expect(resolveImageUrl(once, '/uploads/catalog')).toBe(once)
    })

    it('passes the path through unchanged when no base url is configured', () => {
      expect(resolveImageUrl('media/x.webp', undefined)).toBe('media/x.webp')
      expect(resolveImageUrl('media/x.webp', '')).toBe('media/x.webp')
    })
  })
})
