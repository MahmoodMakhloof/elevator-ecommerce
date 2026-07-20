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

test('mediaPathFor builds a zero-padded relative path', () => {
  assert.equal(mediaPathFor('guide-rail-9mm', 0), 'media/products/guide-rail-9mm/01.webp')
  assert.equal(mediaPathFor('guide-rail-9mm', 9, true), 'media/external/guide-rail-9mm/10.webp')
})
