import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shouldRedirectToLogin } from '../auth-redirect'

test('a 401 on a dashboard page sends the user to login', () => {
  assert.equal(shouldRedirectToLogin(401, '/dashboard'), true)
  assert.equal(shouldRedirectToLogin(401, '/dashboard/listings'), true)
})

test('a 401 raised while already on /login does not redirect', () => {
  // Redirecting here reloads /login, which re-runs checkAuth(), which 401s
  // again — the loop that made the login page unusable.
  assert.equal(shouldRedirectToLogin(401, '/login'), false)
})

test('non-401 failures never redirect', () => {
  assert.equal(shouldRedirectToLogin(403, '/dashboard'), false)
  assert.equal(shouldRedirectToLogin(500, '/dashboard'), false)
  assert.equal(shouldRedirectToLogin(undefined, '/dashboard'), false)
})
