import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildCategorySlugs, buildCategoryRows, buildProductRows } from '../stage6-emit'
import type { CategoryNode, EnrichedProduct } from '../types'

const tree: CategoryNode[] = [
  { path: '231', id: '231', parentPath: null, level: 1, nameAr: 'ماكينات', slug: 'makinat', order: 0 },
  { path: '231_232', id: '232', parentPath: '231', level: 2, nameAr: 'متغيرة', slug: 'motaghayera', order: 1 },
]

const product = {
  sourceUrl: 'https://egylifts.com/wire-05',
  sourceProductId: null,
  slug: 'wire-05',
  nameAr: 'لفة سلك 0.5 مم',
  nameEn: 'Elevator Wire Roll 0.5',
  modelAr: 'M1',
  descAr: null,
  brandAr: 'الجمل',
  stock: 10,
  priceEGP: 350,
  imageUrls: ['https://egylifts.com/a.jpg'],
  categoryPath: '231_232',
  familySlug: 'wire',
  descriptionAr: 'وصف',
  descriptionEn: 'desc',
  metaTitle: 'T', metaTitleAr: 'ت',
  metaDescription: 'D', metaDescriptionAr: 'د',
  keywords: ['a', 'b'],
  specifications: { mm: '0.5' },
  images: ['media/products/wire/01.webp'],
} satisfies EnrichedProduct

test('buildCategoryRows resolves parentPath to a parent slug', () => {
  const rows = buildCategoryRows(tree)
  assert.equal(rows[0].parentSlug, '')
  assert.equal(rows[1].parentSlug, rows[0].slug)
})

test('category slugs are readable english, not the raw category-<path> fallback', () => {
  const rows = buildCategoryRows([
    { path: '231', id: '231', parentPath: null, level: 1, nameAr: 'ماكينات', slug: 'category-231', order: 0 },
  ])
  assert.equal(rows[0].slug, 'traction-machines')
  assert.ok(!rows[0].slug.startsWith('category-'))
})

test('bare-number size categories are qualified by their parent, and never collide', () => {
  const slugs = buildCategorySlugs([
    { path: '223', id: '223', parentPath: null, level: 1, nameAr: 'دليل', slug: '', order: 0 },
    { path: '223_225', id: '225', parentPath: '223', level: 2, nameAr: '16 مم', slug: '16', order: 1 },
    { path: '231', id: '231', parentPath: null, level: 1, nameAr: 'حبل', slug: '', order: 2 },
    { path: '231_226', id: '226', parentPath: '231', level: 2, nameAr: '16 مم', slug: '16', order: 3 },
  ])
  assert.equal(slugs.get('223_225'), 'guide-rail-16')
  assert.equal(slugs.get('231_226'), 'rope-16')
  assert.equal(new Set([...slugs.values()]).size, 4)
})

test('buildProductRows maps categoryPath to the regenerated category slug', () => {
  const rows = buildProductRows([product], tree)
  assert.equal(rows[0].categorySlug, buildCategorySlugs(tree).get('231_232'))
})

test('buildProductRows serialises specifications and images as JSON', () => {
  const row = buildProductRows([product], tree)[0]
  assert.deepEqual(JSON.parse(row.specifications), { mm: '0.5' })
  assert.deepEqual(JSON.parse(row.images), ['media/products/wire/01.webp'])
})

test('buildProductRows joins keywords as a comma separated string', () => {
  assert.equal(buildProductRows([product], tree)[0].keywords, 'a, b')
})

test('buildProductRows carries the scraped price through', () => {
  assert.equal(buildProductRows([product], tree)[0].scrapedPriceEGP, 350)
})
