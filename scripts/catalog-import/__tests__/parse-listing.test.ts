import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseCategoryPage, parseSitemapImages, parseSitemapProductUrls } from '../parse-listing'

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

test('parseSitemapProductUrls includes SEO-slug product urls', () => {
  const xml = readFileSync(resolve(__dirname, '../__fixtures__/sitemap-sample.xml'), 'utf8')
  const urls = parseSitemapProductUrls(xml)
  assert.ok(urls.includes('https://egylifts.com/1-elec-wire-set-05-mm-ar'))
})

test('parseSitemapProductUrls includes route=product/product&product_id=N urls', () => {
  const xml = readFileSync(resolve(__dirname, '../__fixtures__/sitemap-sample.xml'), 'utf8')
  const urls = parseSitemapProductUrls(xml)
  assert.ok(urls.includes('https://egylifts.com/index.php?route=product/product&product_id=5689'))
})

test('parseSitemapProductUrls excludes route=product/category urls', () => {
  // The 200KB truncated fixture happens to end before the sitemap's category
  // entries (they start ~670KB into the real sitemap.xml), so this uses a
  // small synthetic sitemap snippet to exercise the exclusion directly.
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset>
    <url><loc>https://egylifts.com/index.php?route=product/category&amp;path=231</loc></url>
    <url><loc>https://egylifts.com/index.php?route=product/product&amp;product_id=42</loc></url>
    <url><loc>https://egylifts.com/some-seo-slug-product-ar</loc></url>
  </urlset>`
  const urls = parseSitemapProductUrls(xml)
  assert.ok(!urls.some((u) => u.includes('route=product/category')))
  assert.ok(urls.includes('https://egylifts.com/index.php?route=product/product&product_id=42'))
  assert.ok(urls.includes('https://egylifts.com/some-seo-slug-product-ar'))
})

test('parseSitemapProductUrls skips malformed <loc> entries instead of aborting', () => {
  // A malformed <loc> must not abort the entire discovery run. This synthetic
  // sitemap contains empty tags, non-URLs, relative paths, and valid URLs
  // mixed together to verify graceful degradation.
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset>
    <url><loc></loc></url>
    <url><loc>garbage not a url</loc></url>
    <url><loc>/foo/bar</loc></url>
    <url><loc>https://egylifts.com/valid-product-ar</loc></url>
    <url><loc>not even a url at all!@#$</loc></url>
  </urlset>`
  // Must not throw; must include the valid entry.
  const urls = parseSitemapProductUrls(xml)
  assert.ok(urls.includes('https://egylifts.com/valid-product-ar'))
  assert.equal(urls.length, 1)
})
