import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  detectVariantAxis, extractVariantTokens, groupIntoFamilies,
  resolveFamilyCategory, UNCATEGORIZED,
} from '../stage3-group'
import type { RawProduct } from '../types'

const product = (nameAr: string, slug: string, extra: Partial<RawProduct> = {}): RawProduct => ({
  sourceUrl: `https://egylifts.com/${slug}`,
  sourceProductId: null,
  slug,
  nameAr,
  modelAr: null,
  descAr: null,
  brandAr: 'الجمل لمهمات المصاعد',
  stock: 10,
  priceEGP: 100,
  imageUrls: [],
  categoryPath: '237_240',
  ...extra,
})

test('extractVariantTokens strips numeric measurements from the base name', () => {
  const { base, tokens } = extractVariantTokens('لفة سلك 0.5 مم')
  assert.equal(base, 'لفة سلك مم')
  assert.deepEqual(tokens, ['0.5'])
})

test('detectVariantAxis recognises a millimetre axis', () => {
  assert.equal(detectVariantAxis(['لفة سلك 0.5 مم', 'لفة سلك 0.75 مم']), 'mm')
})

test('detectVariantAxis recognises a kilogram capacity axis', () => {
  assert.equal(detectVariantAxis(['ماكينة 800 كجم', 'ماكينة 1000 كجم']), 'kg')
})

test('groupIntoFamilies clusters wire gauges into one family', () => {
  const families = groupIntoFamilies([
    product('لفة سلك 0.5 مم', 'wire-05'),
    product('لفة سلك 0.75 مم', 'wire-075'),
    product('لفة سلك 1 مم', 'wire-1'),
  ])
  assert.equal(families.length, 1)
  assert.equal(families[0].memberSlugs.length, 3)
  assert.equal(families[0].variantAxis, 'mm')
})

test('groupIntoFamilies keeps different brands in different families', () => {
  const families = groupIntoFamilies([
    product('كونتاكتور 25 أمبير', 'c-fuji', { brandAr: 'Fuji' }),
    product('كونتاكتور 25 أمبير', 'c-ls', { brandAr: 'LS' }),
  ])
  assert.equal(families.length, 2)
})

test('groupIntoFamilies gives a singleton product its own family', () => {
  const families = groupIntoFamilies([product('مفتاح حد السرعة', 'governor-switch')])
  assert.equal(families.length, 1)
  assert.deepEqual(families[0].memberSlugs, ['governor-switch'])
  assert.equal(families[0].variantAxis, null)
})

test('an uncategorised product inherits the category of its categorised sibling', () => {
  const families = groupIntoFamilies([
    product('لفة سلك 0.5 مم', 'wire-05', { categoryPath: '237_240' }),
    product('لفة سلك 0.75 مم', 'wire-075', { categoryPath: '' }),
  ])
  assert.equal(families.length, 1)
  assert.equal(families[0].categoryPath, '237_240')
})

test('resolveFamilyCategory takes the majority vote among categorised members', () => {
  const members = [
    product('a', 'a', { categoryPath: '231' }),
    product('a', 'b', { categoryPath: '237' }),
    product('a', 'c', { categoryPath: '237' }),
    product('a', 'd', { categoryPath: '' }),
  ]
  assert.equal(resolveFamilyCategory(members), '237')
})

test('a family with no categorised member falls back to UNCATEGORIZED', () => {
  const families = groupIntoFamilies([product('بند مجهول', 'unknown-part', { categoryPath: '' })])
  assert.equal(families[0].categoryPath, UNCATEGORIZED)
})

test('two all-numeric names under the same brand stay in separate families', () => {
  const families = groupIntoFamilies([
    product('123', 'part-123'),
    product('456', 'part-456'),
  ])
  assert.equal(families.length, 2)
})
