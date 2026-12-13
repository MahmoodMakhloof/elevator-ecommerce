import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildItemUpdatePayload, parseOemList, ItemFormValues } from '../item-payload'

const form = (overrides: Partial<ItemFormValues> = {}): ItemFormValues => ({
  name: 'Door Operator',
  nameAr: 'مشغل الباب',
  description: '',
  descriptionAr: '',
  categoryId: 'cat-1',
  brand: '',
  brandId: '',
  mpn: '',
  oemPartNumbers: '',
  images: ['https://cdn/a.webp', 'https://cdn/b.webp'],
  isActive: true,
  length: '',
  width: '',
  height: '',
  weight: '',
  seoTitle: '',
  seoDescription: '',
  ...overrides,
})

test('removing every image sends an explicit empty array, not undefined', () => {
  const payload = buildItemUpdatePayload(form({ images: [] }))

  assert.deepEqual(payload.images, [])
  // The key must survive JSON serialisation — axios drops `undefined`, and the
  // backend skips any column whose key is absent from the DTO.
  assert.ok('images' in JSON.parse(JSON.stringify(payload)))
})

test('removing one of several images sends the remaining ones', () => {
  const payload = buildItemUpdatePayload(form({ images: ['https://cdn/b.webp'] }))

  assert.deepEqual(payload.images, ['https://cdn/b.webp'])
})

test('untouched images are sent unchanged', () => {
  const payload = buildItemUpdatePayload(form())

  assert.deepEqual(payload.images, ['https://cdn/a.webp', 'https://cdn/b.webp'])
})

test('hiding a product sends isActive:false, not undefined', () => {
  const payload = buildItemUpdatePayload(form({ isActive: false }))

  assert.equal(payload.isActive, false)
  // Same trap as images: `form.isActive || undefined` would drop the key and
  // the product would silently stay visible.
  assert.ok('isActive' in JSON.parse(JSON.stringify(payload)))
})

test('clearing the brand sends an explicit null, not undefined', () => {
  const payload = buildItemUpdatePayload(form({ brandId: '', brand: '' }))

  // Same trap as images and isActive: `form.brandId || undefined` would drop the
  // key, so "no brand" would silently leave the old brand attached.
  assert.equal(payload.brandId, null)
  assert.ok('brandId' in JSON.parse(JSON.stringify(payload)))
})

test('selecting a brand sends its id and keeps the denormalised name in step', () => {
  const payload = buildItemUpdatePayload(form({ brandId: 'b-egec', brand: 'EGEC' }))

  assert.equal(payload.brandId, 'b-egec')
  assert.equal(payload.brand, 'EGEC')
})

test('numeric dimensions are parsed and blanks stay undefined', () => {
  const payload = buildItemUpdatePayload(form({ length: '30.5', weight: '' }))

  assert.equal(payload.length, 30.5)
  assert.equal(payload.weight, undefined)
})

test('sends empty SEO fields so clearing an override reaches the server', () => {
  const payload = buildItemUpdatePayload(form({ seoTitle: '  ', seoDescription: '' }))
  assert.equal(payload.seoTitle, '')
  assert.equal(payload.seoDescription, '')
})

test('trims written SEO fields', () => {
  const payload = buildItemUpdatePayload(form({ seoTitle: ' سعر ماكينة مونتناري ' }))
  assert.equal(payload.seoTitle, 'سعر ماكينة مونتناري')
})

test('clearing the part numbers sends explicit empty values', () => {
  const payload = buildItemUpdatePayload(form({ mpn: '  ', oemPartNumbers: '' }))
  const sent = JSON.parse(JSON.stringify(payload))
  assert.equal(sent.mpn, '')
  assert.deepEqual(sent.oemPartNumbers, [])
})

test('part numbers are trimmed and OEM numbers split on lines and commas', () => {
  const payload = buildItemUpdatePayload(form({ mpn: ' KM-51 0042 ', oemPartNumbers: 'OEM-1\nOEM-2, OEM-1،OEM-3' }))
  assert.equal(payload.mpn, 'KM-51 0042')
  assert.deepEqual(payload.oemPartNumbers, ['OEM-1', 'OEM-2', 'OEM-3'])
  assert.deepEqual(parseOemList(''), [])
})
