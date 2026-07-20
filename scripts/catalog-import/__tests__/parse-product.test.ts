import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseProductPage } from '../parse-product'
import type { ListingRecord } from '../types'

const html = readFileSync(resolve(__dirname, '../__fixtures__/product.html'), 'utf8')

const listing: ListingRecord = {
  sourceUrl: 'https://egylifts.com/1-elec-wire-set-05-mm-ar',
  sourceProductId: null,
  nameAr: 'لفة سلك 0.5 مم',
  modelAr: null,
  shortDescAr: null,
  priceEGP: null,
  listImageUrl: null,
  categoryPath: '237_240',
}

test('parseProductPage extracts brand, stock, model and price', () => {
  const p = parseProductPage(html, listing, null)
  assert.equal(p.nameAr, 'لفة سلك 0.5 مم')
  assert.equal(p.brandAr, 'الجمل لمهمات المصاعد')
  assert.equal(p.stock, 9983)
  assert.equal(p.modelAr, 'لفة سلك 0.5 مم')
  assert.equal(p.priceEGP, 350)
})

test('parseProductPage derives the slug from the source url', () => {
  assert.equal(parseProductPage(html, listing, null).slug, '1-elec-wire-set-05-mm')
})

test('parseProductPage prefers the sitemap image and dedupes image urls', () => {
  const img = 'https://egylifts.com/image/cache/catalog/Products/ELEC/wires/unnamed-1000x1000.jpg'
  const p = parseProductPage(html, { ...listing, listImageUrl: img }, img)
  assert.deepEqual(p.imageUrls, [img])
})

test('parseProductPage keeps description null when the source has none', () => {
  assert.equal(parseProductPage(html, listing, null).descAr, null)
})

// Sitemap-union products carry NO listing name, so the page must supply it. Asserting
// with a populated listing.nameAr would pass even when page parsing is broken.
test('parseProductPage reads the name from the page when the listing has none', () => {
  const bare: ListingRecord = { ...listing, nameAr: '', modelAr: null, categoryPath: '' }
  const p = parseProductPage(html, bare, null)
  assert.equal(p.nameAr, 'لفة سلك 0.5 مم')
  assert.notEqual(p.nameAr, '')
})
