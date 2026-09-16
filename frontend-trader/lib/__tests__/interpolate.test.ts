import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interpolate } from '../i18n/interpolate'

test('fills placeholders', () => {
  assert.equal(interpolate('أهلاً بيك يا {name}', { name: 'أحمد' }), 'أهلاً بيك يا أحمد')
  assert.equal(interpolate('{count} of {total}', { count: 2, total: 5 }), '2 of 5')
})

test('leaves unknown placeholders visible and blanks null values', () => {
  assert.equal(interpolate('Hi {name}', {}), 'Hi {name}')
  assert.equal(interpolate('Hi {name}', { name: null }), 'Hi ')
})
