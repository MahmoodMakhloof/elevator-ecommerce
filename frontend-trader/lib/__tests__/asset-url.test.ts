import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveAssetUrl } from '../asset-url'

test('prefixes API-relative upload paths with the API origin', () => {
  assert.equal(
    resolveAssetUrl('/uploads/logo.png', 'https://api.montralift.com/api/v1'),
    'https://api.montralift.com/uploads/logo.png',
  )
  assert.equal(
    resolveAssetUrl('uploads/logo.png', 'http://localhost:4422/api/v1/'),
    'http://localhost:4422/uploads/logo.png',
  )
})

test('keeps absolute, data and blob URLs untouched', () => {
  const api = 'https://api.montralift.com/api/v1'
  assert.equal(resolveAssetUrl('https://cdn.x.com/a.png', api), 'https://cdn.x.com/a.png')
  assert.equal(resolveAssetUrl('blob:http://localhost/123', api), 'blob:http://localhost/123')
  assert.equal(resolveAssetUrl('data:image/png;base64,AA', api), 'data:image/png;base64,AA')
})

test('never invents localhost when the API URL is missing or relative', () => {
  assert.equal(resolveAssetUrl('/uploads/logo.png', undefined), '/uploads/logo.png')
  assert.equal(resolveAssetUrl('/uploads/logo.png', '/api/v1'), '/uploads/logo.png')
})

test('empty input gives null', () => {
  assert.equal(resolveAssetUrl(null), null)
  assert.equal(resolveAssetUrl('   '), null)
})
