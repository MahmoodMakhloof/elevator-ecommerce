import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseCategoryPage, parseSitemapImages } from '../parse-listing'

const html = readFileSync(resolve(__dirname, '../__fixtures__/category.html'), 'utf8')

test('parseCategoryPage reads the Arabic category name', () => {
  assert.equal(parseCategoryPage(html, '231_232').nameAr, 'ماكينات متغيرة السرعات')
})

test('parseCategoryPage extracts every product tile', () => {
  const { products } = parseCategoryPage(html, '231_232')
  assert.equal(products.length, 50)
})

test('parseCategoryPage extracts fields and strips the limit suffix from urls', () => {
  const { products } = parseCategoryPage(html, '231_232')
  const first = products[0]
  assert.equal(first.sourceUrl, 'https://egylifts.com/-12-800-')
  assert.equal(first.nameAr, 'ماكينة مصعد سيكور 12حصان 800 كجم سرعة واحدة إيطالي')
  assert.equal(first.modelAr, 'ماكينة سيكور 12حصان إيطالي SH140 VVVF')
  assert.equal(first.priceEGP, 153000)
  assert.equal(first.listImageUrl, 'https://egylifts.com/image/cache/catalog/product-1804-250x250.jpg')
  assert.equal(first.categoryPath, '231_232')
})

test('parseSitemapImages maps product urls to their primary image', () => {
  const xml = readFileSync(resolve(__dirname, '../__fixtures__/sitemap-sample.xml'), 'utf8')
  const map = parseSitemapImages(xml)
  assert.equal(
    map['https://egylifts.com/1-elec-wire-set-05-mm-ar'],
    'https://egylifts.com/image/cache/catalog/Products/ELEC/wires/unnamed-1000x1000.jpg',
  )
})
