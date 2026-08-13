import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canUsePortal } from '../portal-access'

// This portal serves suppliers AND cabin manufacturers. The rule was written
// out by hand in three separate places, each as `role === "TRADER"`, and every
// one of them locked manufacturers out:
//   - the login page signed them back out with "only traders can access"
//   - /dashboard bounced them to /login on arrival
//   - / sent them to /login instead of their dashboard
// One function, one rule, so a fourth copy cannot drift.

test('a supplier can use the portal', () => {
  assert.equal(canUsePortal('TRADER'), true)
})

test('a cabin manufacturer can use the portal', () => {
  assert.equal(canUsePortal('CABIN_MANUFACTURER'), true)
})

test('admins and customers cannot — they have their own apps', () => {
  assert.equal(canUsePortal('ADMIN'), false)
  assert.equal(canUsePortal('CUSTOMER'), false)
})

test('an absent role is never allowed', () => {
  // checkAuth() has not resolved yet, or the session is gone. Defaulting to
  // "allowed" here would flash the dashboard at a signed-out visitor.
  assert.equal(canUsePortal(undefined), false)
  assert.equal(canUsePortal(null), false)
  assert.equal(canUsePortal(''), false)
})

test('an unknown role is rejected rather than assumed friendly', () => {
  assert.equal(canUsePortal('FINANCE'), false)
})
