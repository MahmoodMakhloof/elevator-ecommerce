import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildItemUpdatePayload, ItemFormValues } from '../item-payload'

const form = (overrides: Partial<ItemFormValues> = {}): ItemFormValues => ({
  name: 'Door Operator',
  nameAr: 'مشغل الباب',
  description: '',
  descriptionAr: '',
  categoryId: 'cat-1',
  brand: '',
  images: ['https://cdn/a.webp', 'https://cdn/b.webp'],
  isActive: true,
  length: '',
  width: '',
  height: '',
  weight: '',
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

test('numeric dimensions are parsed and blanks stay undefined', () => {
  const payload = buildItemUpdatePayload(form({ length: '30.5', weight: '' }))

  assert.equal(payload.length, 30.5)
  assert.equal(payload.weight, undefined)
})
