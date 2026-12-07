import { test } from 'node:test'
import assert from 'node:assert/strict'
import { looksTemporaryPassword } from '../temp-password'

test('recognises the shape of an emailed temporary password', () => {
  assert.equal(looksTemporaryPassword('Ab3@kPq9Zx#mT7+w'), true)
})

test('ignores ordinary passwords', () => {
  assert.equal(looksTemporaryPassword('password123'), false)
  assert.equal(looksTemporaryPassword('Ab3@kPq9Zx#mT7+'), false) // 15 chars
  assert.equal(looksTemporaryPassword('Ab3@kPq9Zx#mT7+0'), false) // look-alike 0
  assert.equal(looksTemporaryPassword('abcdefghijkmnpq2'), false) // no upper / symbol
  assert.equal(looksTemporaryPassword(undefined), false)
})
