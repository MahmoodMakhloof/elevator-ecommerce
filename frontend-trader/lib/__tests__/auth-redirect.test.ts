import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  isAuthPage,
  isCredentialCheckRequest,
  shouldRedirectToLogin,
} from '../auth-redirect'

test('a 401 on a dashboard page sends the user to login', () => {
  assert.equal(shouldRedirectToLogin(401, '/dashboard'), true)
  assert.equal(shouldRedirectToLogin(401, '/dashboard/listings'), true)
  assert.equal(shouldRedirectToLogin(401, '/dashboard/listings', '/supplier/listings'), true)
})

test('a 401 raised while already on /login does not redirect', () => {
  // Redirecting here reloads /login, which re-runs checkAuth(), which 401s
  // again — the loop that made the login page unusable.
  assert.equal(shouldRedirectToLogin(401, '/login'), false)
})

test('no auth page redirects on 401 — forgot and reset password included', () => {
  // A signed-out user asking for a reset link was bounced back to /login by
  // the checkAuth() 401 on mount.
  assert.equal(shouldRedirectToLogin(401, '/forgot-password'), false)
  assert.equal(shouldRedirectToLogin(401, '/reset-password'), false)
  assert.equal(shouldRedirectToLogin(401, '/reset-password', '/auth/me'), false)
})

test('a wrong current password is a form error, not a lost session', () => {
  assert.equal(
    shouldRedirectToLogin(401, '/dashboard/settings', '/auth/change-password'),
    false,
  )
  assert.equal(
    shouldRedirectToLogin(401, '/dashboard/settings', 'http://api/api/v1/auth/change-password'),
    false,
  )
})

test('non-401 failures never redirect', () => {
  assert.equal(shouldRedirectToLogin(403, '/dashboard'), false)
  assert.equal(shouldRedirectToLogin(500, '/dashboard'), false)
  assert.equal(shouldRedirectToLogin(undefined, '/dashboard'), false)
})

test('isAuthPage matches exact auth routes only', () => {
  assert.equal(isAuthPage('/login'), true)
  assert.equal(isAuthPage('/reset-password'), true)
  assert.equal(isAuthPage('/login-help'), false)
  assert.equal(isAuthPage('/dashboard'), false)
  assert.equal(isAuthPage(null), false)
})

test('isCredentialCheckRequest ignores query strings and other auth routes', () => {
  assert.equal(isCredentialCheckRequest('/auth/login?x=1'), true)
  assert.equal(isCredentialCheckRequest('/auth/me'), false)
  assert.equal(isCredentialCheckRequest(undefined), false)
})
