import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exclusionFor } from '../exclude'
import { classify, isLeafSlug, TAXONOMY } from '../taxonomy'
import { curate, curateSpecifications } from '../stage7-curate'
import type { EnrichedProduct } from '../types'

const product = (over: Partial<EnrichedProduct> = {}): EnrichedProduct => ({
  sourceUrl: 'https://egylifts.com/x', sourceProductId: null, slug: 'x',
  nameAr: 'دليل 16 مم إيطالي', modelAr: null, descAr: null, brandAr: 'EGEC',
  stock: 10, priceEGP: 100, imageUrls: [], categoryPath: '223_224',
  familySlug: 'f', nameEn: '', descriptionAr: '', descriptionEn: '',
  metaTitle: '', metaTitleAr: '', metaDescription: '', metaDescriptionAr: '',
  keywords: [], specifications: {}, images: ['media/products/f/a.webp'],
  ...over,
})

test('exclusionFor drops labour services', () => {
  assert.equal(exclusionFor('طلب خدمة رسومات هندسية للمصعد').excluded, true)
  assert.equal(exclusionFor('خدمة تركيب -كونتاكتور -لوحة كنترول').excluded, true)
})

test('exclusionFor keeps call-station products that merely contain "طلب"', () => {
  assert.equal(exclusionFor('طلب لطش بلس متكرر - الهندسية').excluded, false)
  assert.equal(exclusionFor('علبة طلبات المتحدة لاتش - LGSG3025').excluded, false)
})

test('exclusionFor drops off-domain site equipment', () => {
  assert.equal(exclusionFor('حجر صاروخ 9 بوصة - كيداس ألماني').excluded, true)
  assert.equal(exclusionFor('ARC 250 ماكينة لحام ماكوتا').excluded, true)
  assert.equal(exclusionFor('مولد 45 ك.ف.أ - إيجار').excluded, true)
})

test('exclusionFor keeps Hilti anchor bolts, which are a real rail fixing', () => {
  assert.equal(exclusionFor('مسمار هيلتي - 16 مم').excluded, false)
  assert.equal(exclusionFor('بنطة هيلتي ألماني').excluded, true)
})

test('every taxonomy node points at a parent that exists', () => {
  const slugs = new Set(TAXONOMY.map((n) => n.slug))
  for (const node of TAXONOMY) {
    if (node.parentSlug) assert.equal(slugs.has(node.parentSlug), true, node.slug)
  }
})

test('classify returns a leaf, never a bare root', () => {
  const leaf = classify('كونتاكتور فوجي 40 امبير- ياباني')
  assert.equal(leaf, 'contactors')
  assert.equal(isLeafSlug(leaf as string), true)
})

test('classify separates contactors from circuit breakers, which shared one source node', () => {
  assert.equal(classify('كونتاكتور شنايدر 9 أمبير'), 'contactors')
  assert.equal(classify('قاطع تيار شنايدر ثلاثي 100 أمبير'), 'circuit-breakers')
})

test('classify does not mistake "كاملة" for a door cam', () => {
  // "كام" is a prefix of "كاملة" (complete); the rail set below is not a cam.
  assert.equal(classify('دليل 5 ملم إيطالي كاملة مع سبورتينا وفلنشة'), 'guide-rails')
})

test('classify files a hydraulic controller as a control panel, not a hydraulic unit', () => {
  assert.equal(classify('كنترول هيدروليك - 4 وقفات - أرترونيك'), 'control-panels')
  assert.equal(classify('زيت هيدروليك - AW46 - عبوة 16 لتر'), 'oils-and-lubricants')
})

test('classify recognises automatic doors that omit the word "أوتوماتيك"', () => {
  assert.equal(classify('باب فيرميتور خارجي 70 سم سنتر'), 'automatic-doors')
  assert.equal(classify('باب فورجيه 3 مربعات 70 سم يمين دور ليفت'), 'semi-automatic-doors')
})

test('curateSpecifications strips the Arabic model and brand from the English spec map', () => {
  const specs = curateSpecifications(
    { mm: '16', model: 'دليل 16 مم', brand: 'الجمل لمهمات المصاعد' },
    'Guide Rail 16 mm', 'El Gamal Elevator Supplies',
  )
  assert.deepEqual(specs, { mm: '16', brand: 'El Gamal Elevator Supplies', model: 'Guide Rail 16 mm' })
})

test('curate excludes services, classifies the rest and reports nothing unresolved', () => {
  const { curated, report } = curate([
    product({ slug: 'a', nameAr: 'دليل 16 مم إيطالي' }),
    product({ slug: 'b', nameAr: 'طلب خدمة فحص ودعم فني' }),
  ])
  assert.equal(curated.length, 1)
  assert.equal(curated[0].categorySlug, 'guide-rails')
  assert.equal(curated[0].name, 'Guide Rail 16 mm Italian')
  assert.equal(report.unclassified.length, 0)
  assert.deepEqual(report.unresolvedTokens, {})
  assert.equal(Object.values(report.excluded).reduce((a, b) => a + b, 0), 1)
})

test('curate collapses two source rows that render to one name in one category', () => {
  const { curated, report } = curate([
    product({ slug: 'a', nameAr: 'باب سيلكم 70 سم داخلي شمال' }),
    product({ slug: 'b', nameAr: 'باب سيلكم داخلى 70 سم شمال' }),
  ])
  assert.equal(curated.length, 1)
  assert.equal(report.duplicatesCollapsed, 1)
})

test('curate emits bilingual copy with no Arabic in the English fields', () => {
  const { curated } = curate([product()])
  const [p] = curated
  assert.equal(/[؀-ۿ]/.test(p.name), false)
  assert.equal(/[؀-ۿ]/.test(p.description), false)
  assert.equal(/[؀-ۿ]/.test(p.metaDescription), false)
  assert.equal(/[؀-ۿ]/.test(p.descriptionAr), true)
  assert.ok(p.metaTitle.length <= 60)
  assert.ok(p.metaDescription.length <= 155)
})
