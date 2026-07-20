import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMetaTitle, specializeVariant, truncateMeta, valueForAxis } from '../stage4-enrich'
import { TemplateProvider } from '../enrich-provider'
import type { Family, FamilyCopy, RawProduct } from '../types'

const family: Family = {
  familySlug: 'elec-wire-set',
  baseNameAr: 'لفة سلك مم',
  brandAr: 'الجمل لمهمات المصاعد',
  categoryPath: '237_240',
  variantAxis: 'mm',
  memberSlugs: ['wire-05', 'wire-075'],
}

const copy: FamilyCopy = {
  nameEn: 'Elevator Wire Roll',
  descriptionAr: 'لفة سلك نحاسي مخصصة لتوصيلات المصاعد الكهربائية بمعايير الأمان القياسية.',
  descriptionEn: 'Copper wire roll for elevator electrical wiring, built to standard safety specs.',
  keywords: ['سلك مصاعد', 'elevator wire'],
  specKeys: ['gauge'],
}

const product: RawProduct = {
  sourceUrl: 'https://egylifts.com/1-elec-wire-set-05-mm-ar',
  sourceProductId: null,
  slug: 'wire-05',
  nameAr: 'لفة سلك 0.5 مم',
  modelAr: 'لفة سلك 0.5 مم',
  descAr: null,
  brandAr: 'الجمل لمهمات المصاعد',
  stock: 9983,
  priceEGP: 350,
  imageUrls: [],
  categoryPath: '237_240',
}

test('buildMetaTitle appends the brand and stays within 60 characters', () => {
  const title = buildMetaTitle('لفة سلك 0.5 مم', 'الجمل')
  assert.ok(title.includes('لفة سلك 0.5 مم'))
  assert.ok(title.length <= 60)
})

test('truncateMeta cuts on a word boundary without exceeding the limit', () => {
  const out = truncateMeta('one two three four five six seven eight nine ten', 20)
  assert.ok(out.length <= 20)
  assert.ok(!out.endsWith(' '))
})

test('specializeVariant injects the variant value into the Arabic description', () => {
  const e = specializeVariant(product, family, copy)
  assert.ok(e.descriptionAr.includes('0.5'))
  assert.equal(e.familySlug, 'elec-wire-set')
})

// nameEn is translated from the product's OWN Arabic name, not the family base plus a
// suffix — the base has had its measurement stripped, which strands the unit word
// mid-name ("Roll Wire mm 0.5" rather than "Roll Wire 0.5 mm").
test('specializeVariant builds a unique English name per variant', () => {
  const e = specializeVariant(product, family, copy)
  assert.ok(e.nameEn.includes('0.5'), `expected the variant value, got: ${e.nameEn}`)
  assert.ok(e.nameEn.includes('Wire'), `expected the translated head noun, got: ${e.nameEn}`)
  assert.ok(!/[؀-ۿ]/.test(e.nameEn), `expected no arabic script, got: ${e.nameEn}`)

  const sibling = specializeVariant(
    { ...product, slug: 'wire-075', nameAr: 'لفة سلك 0.75 مم' },
    family,
    copy,
  )
  assert.notEqual(e.nameEn, sibling.nameEn)
  assert.ok(sibling.nameEn.includes('0.75'))
})

test('specializeVariant records the variant axis in specifications', () => {
  const e = specializeVariant(product, family, copy)
  assert.equal(e.specifications.mm, '0.5')
  assert.equal(e.specifications.model, 'لفة سلك 0.5 مم')
})

test('specializeVariant keeps meta description within 160 characters', () => {
  const e = specializeVariant(product, family, copy)
  assert.ok(e.metaDescriptionAr.length <= 160)
  assert.ok(e.metaDescription.length <= 160)
})

test('TemplateProvider produces bilingual copy with no API key', async () => {
  const out = await new TemplateProvider().enrichFamily({
    baseNameAr: 'لفة سلك مم',
    brandAr: 'الجمل لمهمات المصاعد',
    categoryNameAr: 'أسلاك',
    variantAxis: 'mm',
    sampleNamesAr: ['لفة سلك 0.5 مم'],
  })
  assert.ok(out.nameEn.includes('Wire'))
  assert.ok(out.descriptionAr.length > 80)
  assert.ok(out.descriptionEn.length > 80)
  assert.ok(out.keywords.length >= 3)
})

// Regression guard: the old `tokens[0] ?? null` grabbed the FIRST number in the
// name regardless of which unit it belonged to, so a battery named "12 فولت - 18
// أمبير" was filed under amp=12 (the volts) instead of amp=18.
test('valueForAxis picks the number adjacent to the axis unit, not the first number in the name', () => {
  assert.equal(valueForAxis('بطارية 12 فولت - 18 أمبير فييتنامي', 'amp'), '18')
  assert.equal(valueForAxis('بطارية 12 فولت - 18 أمبير فييتنامي', 'volt'), '12')
})

test('valueForAxis picks the kg value over an unrelated leading hp number', () => {
  assert.equal(valueForAxis('ماكينة مصعد سيكور 12حصان 800 كجم سرعة واحدة إيطالي', 'kg'), '800')
  assert.equal(valueForAxis('ماكينة مصعد سيكور 12حصان 800 كجم سرعة واحدة إيطالي', 'hp'), '12')
})

test('valueForAxis returns null when no number sits next to the axis unit', () => {
  assert.equal(valueForAxis('كونتاكتور بدون مقاس', 'amp'), null)
  assert.equal(valueForAxis('لفة سلك 0.5 مم', 'volt'), null)
})

test('valueForAxis returns null for an unknown axis', () => {
  assert.equal(valueForAxis('لفة سلك 0.5 مم', 'unknown-axis'), null)
  assert.equal(valueForAxis('لفة سلك 0.5 مم', null), null)
})

test('TemplateProvider omits the brand clause when brand is unknown', async () => {
  const out = await new TemplateProvider().enrichFamily({
    baseNameAr: 'كونتاكتور',
    brandAr: null,
    categoryNameAr: 'كهرباء',
    variantAxis: null,
    sampleNamesAr: ['كونتاكتور 25 أمبير'],
  })
  assert.equal(out.nameEn, 'Contactor')
  assert.ok(!out.descriptionEn.includes('supplied by'))
  assert.deepEqual(out.specKeys, [])
})
