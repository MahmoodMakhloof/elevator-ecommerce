import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  localizedDescription,
  secondaryDescription,
  apiOrigin,
  collectLeafCategories,
  firstImageUrl,
  localizedBrand,
  localizedName,
  parseWholeNumber,
  pluralize,
  resolveImageUrl,
  secondaryName,
  stockLevel,
} from '../catalog'

const days = {
  zero: 'نفس اليوم',
  one: 'يوم واحد',
  two: 'يومين',
  few: '{n} أيام',
  many: '{n} يوم',
  other: '{n} يوم',
}
const daysEn = {
  zero: 'Same day',
  one: '{n} day',
  two: '{n} days',
  few: '{n} days',
  many: '{n} days',
  other: '{n} days',
}

test('localizedName prefers the active language and falls back', () => {
  assert.equal(localizedName({ name: 'Rope', nameAr: 'حبل' }, 'ar'), 'حبل')
  assert.equal(localizedName({ name: 'Rope', nameAr: 'حبل' }, 'en'), 'Rope')
  assert.equal(localizedName({ name: 'Rope', nameAr: null }, 'ar'), 'Rope')
  assert.equal(localizedName({ name: '', nameAr: 'حبل' }, 'en'), 'حبل')
  assert.equal(localizedName(null, 'ar'), '')
})

test('secondaryName only when different', () => {
  assert.equal(secondaryName({ name: 'Rope', nameAr: 'حبل' }, 'ar'), 'Rope')
  assert.equal(secondaryName({ name: 'Rope', nameAr: 'Rope' }, 'ar'), '')
  assert.equal(secondaryName({ name: 'Rope' }, 'en'), '')
})

test('localizedBrand uses the relation, then the scalars', () => {
  assert.equal(localizedBrand({ brand: 'Fuji', brandRef: { name: 'Fuji', nameAr: 'فوجي' } }, 'ar'), 'فوجي')
  assert.equal(localizedBrand({ brand: 'Fuji' }, 'ar'), 'Fuji')
  assert.equal(localizedBrand({}, 'en'), '')
})

test('image URLs get the API origin', () => {
  assert.equal(apiOrigin('https://api.montralift.com/api/v1'), 'https://api.montralift.com')
  assert.equal(apiOrigin('http://localhost:4422/api/v1/'), 'http://localhost:4422')
  assert.equal(resolveImageUrl('/uploads/a.jpg', 'https://api.x.com/api/v1'), 'https://api.x.com/uploads/a.jpg')
  assert.equal(resolveImageUrl('uploads/a.jpg', 'https://api.x.com/api/v1'), 'https://api.x.com/uploads/a.jpg')
  assert.equal(resolveImageUrl('https://cdn.x.com/a.jpg'), 'https://cdn.x.com/a.jpg')
  assert.equal(resolveImageUrl(''), null)
  assert.equal(apiOrigin(undefined), '')
  assert.equal(resolveImageUrl('/uploads/a.jpg', '/api/v1'), '/uploads/a.jpg')
  assert.equal(firstImageUrl(['', '/uploads/b.png'], 'https://api.x.com/api/v1'), 'https://api.x.com/uploads/b.png')
  assert.equal(firstImageUrl(null), null)
})

test('pluralize picks Arabic forms', () => {
  assert.equal(pluralize(0, days, 'ar'), 'نفس اليوم')
  assert.equal(pluralize(1, days, 'ar'), 'يوم واحد')
  assert.equal(pluralize(2, days, 'ar'), 'يومين')
  assert.equal(pluralize(7, days, 'ar'), '7 أيام')
  assert.equal(pluralize(14, days, 'ar'), '14 يوم')
  assert.equal(pluralize(100, days, 'ar'), '100 يوم')
  assert.equal(pluralize(1, daysEn, 'en'), '1 day')
  assert.equal(pluralize(7, daysEn, 'en'), '7 days')
})

test('stockLevel', () => {
  assert.equal(stockLevel(0), 'out')
  assert.equal(stockLevel(3), 'low')
  assert.equal(stockLevel(50), 'ok')
})

test('parseWholeNumber validates without truncating', () => {
  assert.deepEqual(parseWholeNumber('12', 1), { ok: true, value: 12 })
  assert.deepEqual(parseWholeNumber('١٢', 0), { ok: true, value: 12 })
  assert.equal(parseWholeNumber('', 0).ok, false)
  assert.deepEqual(parseWholeNumber('2.5', 0), { ok: false, error: 'integer', min: 0 })
  assert.deepEqual(parseWholeNumber('0', 1), { ok: false, error: 'min', min: 1 })
  assert.deepEqual(parseWholeNumber('-1', 0), { ok: false, error: 'min', min: 0 })
  assert.deepEqual(parseWholeNumber('1e3', 0), { ok: false, error: 'number', min: 0 })
  assert.deepEqual(parseWholeNumber('abc', 0), { ok: false, error: 'number', min: 0 })
})

test('collectLeafCategories offers only sub-categories, grouped by their main', () => {
  const tree = [
    {
      id: 'doors',
      name: 'Doors',
      nameAr: 'الأبواب',
      children: [
        { id: 'auto', name: 'Automatic Doors', nameAr: 'أبواب أوتوماتيك' },
        { id: 'semi', name: 'Semi-Automatic Doors', nameAr: 'أبواب نصف أوتوماتيك' },
      ],
    },
    // A main with no children at all is a dead end: the backend refuses it, so
    // it must not be offered as if it were a leaf.
    { id: 'rails', name: 'Rails', nameAr: 'قضبان', children: [] },
  ]

  const ar = collectLeafCategories(tree, 'ar')
  assert.deepEqual(
    ar.map((l) => [l.category.id, l.group]),
    [
      ['auto', 'الأبواب'],
      ['semi', 'الأبواب'],
    ],
  )
  assert.equal(collectLeafCategories(tree, 'en')[0].group, 'Doors')
  assert.deepEqual(collectLeafCategories([], 'ar'), [])
})

test('collectLeafCategories keeps the top-level group for deeper nesting', () => {
  const tree = [
    {
      id: 'a',
      name: 'Main',
      nameAr: 'رئيسي',
      children: [
        { id: 'b', name: 'Mid', nameAr: 'وسط', children: [{ id: 'c', name: 'Leaf', nameAr: 'ورقة' }] },
      ],
    },
  ]
  assert.deepEqual(
    collectLeafCategories(tree, 'ar').map((l) => [l.category.id, l.group]),
    [['c', 'رئيسي']],
  )
})

test('localizedDescription prefers the active language and falls back; secondaryDescription only when different', () => {
  const item = { description: '12V adapter for car displays', descriptionAr: '  أدابتور ١٢ فولت لشاشات الكابينة ' }
  assert.equal(localizedDescription(item, 'ar'), 'أدابتور ١٢ فولت لشاشات الكابينة')
  assert.equal(localizedDescription(item, 'en'), '12V adapter for car displays')
  assert.equal(secondaryDescription(item, 'ar'), '12V adapter for car displays')
  assert.equal(localizedDescription({ description: 'Only English' }, 'ar'), 'Only English')
  assert.equal(secondaryDescription({ description: 'Only English' }, 'ar'), '')
  assert.equal(localizedDescription({ descriptionAr: '   ' }, 'ar'), '')
  assert.equal(localizedDescription(null, 'ar'), '')
})
