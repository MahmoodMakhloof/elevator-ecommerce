import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeProductUrl, slugFromProductUrl, slugify } from '../slug'

test('normalizeProductUrl strips the limit query suffix', () => {
  assert.equal(
    normalizeProductUrl('https://egylifts.com/-12-800-?limit=100'),
    'https://egylifts.com/-12-800-',
  )
})

test('normalizeProductUrl leaves id-style urls intact but drops limit', () => {
  assert.equal(
    normalizeProductUrl('https://egylifts.com/index.php?route=product/product&product_id=5689&limit=100'),
    'https://egylifts.com/index.php?route=product/product&product_id=5689',
  )
})

test('slugFromProductUrl uses the path segment and strips the -ar suffix', () => {
  assert.equal(slugFromProductUrl('https://egylifts.com/1-elec-wire-set-05-mm-ar'), '1-elec-wire-set-05-mm')
})

test('slugFromProductUrl falls back to product id for id-style urls', () => {
  assert.equal(
    slugFromProductUrl('https://egylifts.com/index.php?route=product/product&product_id=5689'),
    'product-5689',
  )
})

test('slugFromProductUrl produces a stable slug for a punctuation-only path', () => {
  assert.equal(slugFromProductUrl('https://egylifts.com/-12-800-'), '12-800')
})

test('slugify lowercases, strips diacritics and collapses separators', () => {
  assert.equal(slugify('Fuji  Contactor 25A!!'), 'fuji-contactor-25a')
})
