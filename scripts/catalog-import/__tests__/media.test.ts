import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classifyOrigin, mediaPathFor } from '../stage5-media'

test('classifyOrigin marks egylifts images as high-risk competitor content', () => {
  const c = classifyOrigin('https://egylifts.com/image/cache/catalog/x.jpg')
  assert.equal(c.originType, 'competitor')
  assert.equal(c.reuseRisk, 'high')
})

test('classifyOrigin marks known manufacturer domains as low risk', () => {
  const c = classifyOrigin('https://www.fujielectric.com/products/img/inverter.jpg')
  assert.equal(c.originType, 'manufacturer')
  assert.equal(c.reuseRisk, 'low')
})

test('classifyOrigin marks marketplaces as medium risk', () => {
  assert.equal(classifyOrigin('https://www.alibaba.com/p/img.jpg').reuseRisk, 'medium')
})

test('classifyOrigin defaults unknown domains to medium risk', () => {
  const c = classifyOrigin('https://random-shop.example/img.jpg')
  assert.equal(c.originType, 'unknown')
  assert.equal(c.reuseRisk, 'medium')
})

test('mediaPathFor builds a content-addressed relative path from the sha256', () => {
  const sha256 = 'a1b2c3d4e5f60718293a4b5c6d7e8f9011121314151617181920212223242526'
  const path = mediaPathFor('guide-rail-9mm', sha256)
  assert.ok(path.includes('guide-rail-9mm'), `expected family slug in path, got: ${path}`)
  assert.ok(path.includes(sha256.slice(0, 12)), `expected first 12 hash chars in path, got: ${path}`)
  assert.ok(path.endsWith('.webp'), `expected .webp extension, got: ${path}`)
  assert.equal(path, 'media/products/guide-rail-9mm/a1b2c3d4e5f6.webp')
})

test('mediaPathFor routes external images under media/external/', () => {
  const sha256 = 'ffeeddccbbaa00112233445566778899aabbccddeeff0011223344556677'
  const path = mediaPathFor('guide-rail-9mm', sha256, true)
  assert.ok(path.startsWith('media/external/'), `expected external routing, got: ${path}`)
  assert.ok(path.includes('guide-rail-9mm'))
  assert.ok(path.includes(sha256.slice(0, 12)))
  assert.ok(path.endsWith('.webp'))
})

// Regression guard for the bug where a per-product image index reset per product
// but wrote into a per-family directory, so product 2's first image collided with
// product 1's "01.webp" path and never got its own file downloaded.
test('mediaPathFor gives two different image contents in the same family different paths', () => {
  const hashOfImageA = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
  const hashOfImageB = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
  const pathA = mediaPathFor('rail-guide-mm-imported', hashOfImageA)
  const pathB = mediaPathFor('rail-guide-mm-imported', hashOfImageB)
  assert.notEqual(pathA, pathB, 'two distinct source images in the same family must not collide on path')
})
