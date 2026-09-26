import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getErrorMessage, getErrorStatus } from '../api/errors'
import { ar } from '../i18n/messages/ar'
import { en } from '../i18n/messages/en'

const axiosErr = (status: number, data?: unknown) => ({
  isAxiosError: true,
  message: `Request failed with status code ${status}`,
  response: { status, data },
})

test('never shows the raw axios message', () => {
  const msg = getErrorMessage(axiosErr(500), en)
  assert.doesNotMatch(msg, /status code/)
  assert.equal(msg, en.errors.server)
})

test('maps known backend messages to friendly localized text', () => {
  assert.equal(
    getErrorMessage(axiosErr(401, { message: 'Invalid credentials' }), ar),
    ar.errors.invalidCredentials,
  )
  assert.equal(
    getErrorMessage(axiosErr(401, { message: 'Current password is incorrect' }), en),
    en.errors.currentPasswordIncorrect,
  )
  assert.equal(
    getErrorMessage(axiosErr(400, { message: 'Invalid or expired reset token' }), ar),
    ar.errors.invalidResetToken,
  )
  assert.equal(
    getErrorMessage(axiosErr(400, { code: 'INSUFFICIENT_STOCK', message: 'x' }), en),
    en.errors.insufficientStock,
  )
})

test('Arabic backend text is shown to Arabic users only', () => {
  const body = { message: 'عذراً، الصنف غير متوفر في المخزون حالياً.' }
  assert.equal(getErrorMessage(axiosErr(400, body), ar), body.message)
  assert.equal(getErrorMessage(axiosErr(400, body), en), en.errors.badRequest)
})

test('technical English messages fall back to status text', () => {
  const body = { message: ['supplierPrice must be a positive number'] }
  assert.equal(getErrorMessage(axiosErr(400, body), en), en.errors.badRequest)
  assert.equal(
    getErrorMessage(axiosErr(403, { message: 'Forbidden resource' }), en),
    en.errors.forbidden,
  )
})

test('short human English business messages pass through in English', () => {
  const body = { message: 'This listing is already paused.' }
  assert.equal(getErrorMessage(axiosErr(409, body), en), body.message)
  assert.equal(getErrorMessage(axiosErr(409, body), ar), ar.errors.conflict)
})

test('status codes map to localized text', () => {
  assert.equal(getErrorMessage(axiosErr(404), ar), ar.errors.notFound)
  assert.equal(getErrorMessage(axiosErr(429), ar), ar.errors.tooManyRequests)
  assert.equal(getErrorMessage(axiosErr(503), ar), ar.errors.serviceUnavailable)
  assert.equal(getErrorMessage(axiosErr(401), ar), ar.errors.sessionExpired)
})

test('network and timeout errors without a response', () => {
  assert.equal(getErrorMessage({ isAxiosError: true, code: 'ERR_NETWORK' }, en), en.errors.network)
  assert.equal(getErrorMessage({ isAxiosError: true, code: 'ECONNABORTED' }, en), en.errors.timeout)
})

test('plain errors and junk use the fallback, never developer text', () => {
  assert.equal(getErrorMessage(new Error('Cannot read properties of undefined'), en), en.errors.generic)
  assert.equal(getErrorMessage('boom', ar, 'custom'), 'custom')
  assert.equal(getErrorMessage(undefined, ar), ar.errors.generic)
})

test('getErrorStatus reads the response status', () => {
  assert.equal(getErrorStatus(axiosErr(418)), 418)
  assert.equal(getErrorStatus(new Error('x')), undefined)
})

test('email change without / with a wrong current password maps to field text', () => {
  assert.equal(
    getErrorMessage(axiosErr(400, { message: 'Current password is required to change the email address' }), ar),
    ar.errors.currentPasswordRequired,
  )
  assert.equal(
    getErrorMessage(axiosErr(400, { message: 'Current password is incorrect' }), ar),
    ar.errors.currentPasswordIncorrect,
  )
})
