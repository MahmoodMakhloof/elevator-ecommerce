import { test } from 'node:test'
import assert from 'node:assert/strict'
import { currencyParts, formatCurrency, formatDate, formatNumber, formatRelativeTime } from '../utils'

// Owner request: "75 ج" not "75.00 ج" anywhere in the system. Intl inserts
// locale digits and a currency sign, so assert on the digits rather than the
// exact string — what must never appear is a fractional part.
const digits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))

test('whole pounds are shown without piastres', () => {
  const out = digits(formatCurrency(75))
  assert.match(out, /75/)
  assert.doesNotMatch(out, /75[.,٫]0/)
})

test('a fractional amount is rounded to a whole pound', () => {
  const out = digits(formatCurrency(1574.6))
  assert.match(out, /1[,٬]?575/)
  assert.doesNotMatch(out, /[.٫]\d/)
})

test('English money is whole pounds too, with Latin digits', () => {
  const out = formatCurrency(1574.6, 'en')
  assert.match(out, /1,575/)
  assert.match(out, /EGP/)
  assert.doesNotMatch(out, /\.\d/)
})

test('Arabic money uses Latin digits (docs/DESIGN_PREMIUM.md rule 6)', () => {
  const out = formatCurrency(4150, 'ar')
  assert.match(out, /4,150/)
  assert.doesNotMatch(out, /[٠-٩]/)
})

test('the Arabic currency has no closing dot', () => {
  assert.match(formatCurrency(4150, 'ar'), /4,150.ج\.م\u200f?$/)
})

test('currencyParts splits the number from the currency label', () => {
  assert.deepEqual(currencyParts(4150, 'ar'), { number: '4,150', currency: 'ج.م' })
  assert.deepEqual(currencyParts(4150, 'en'), { number: '4,150', currency: 'EGP' })
})

test('Prisma Decimal strings and junk are handled', () => {
  assert.match(formatCurrency('1200.40', 'en'), /1,200/)
  assert.match(formatCurrency(undefined, 'en'), /0/)
  assert.match(formatCurrency('not-a-number', 'en'), /0/)
})

test('formatNumber groups without decimals', () => {
  assert.equal(formatNumber(12345, 'en'), '12,345')
})

test('formatDate follows the locale and never prints Invalid Date', () => {
  const d = '2026-09-16T10:30:00Z'
  assert.match(formatDate(d, { locale: 'en' }), /2026/)
  assert.match(digits(formatDate(d, { locale: 'ar' })), /2026/)
  assert.equal(formatDate('garbage', { locale: 'en' }), '')
  assert.equal(formatDate(null), '')
  assert.ok(
    formatDate(d, { locale: 'en', withTime: true }).length >
      formatDate(d, { locale: 'en' }).length,
  )
})

test('formatRelativeTime uses relative units for recent dates', () => {
  const now = new Date('2026-09-16T12:00:00Z')
  assert.match(formatRelativeTime('2026-09-16T11:55:00Z', 'en', now), /5 minutes ago/)
  assert.match(formatRelativeTime('2026-09-16T09:00:00Z', 'en', now), /3 hours ago/)
  assert.match(formatRelativeTime('2026-08-01T09:00:00Z', 'en', now), /2026/)
})

test('money follows the business currency once it is known (EGP before)', async () => {
  const { setActiveCurrency, getActiveCurrency, currencyOfCommerce } = await import('../utils')
  try {
    assert.equal(getActiveCurrency(), 'EGP')
    setActiveCurrency('SAR')
    assert.equal(currencyParts(1200, 'en').currency, 'SAR')
    assert.match(formatCurrency(1200, 'en'), /SAR/)
    assert.doesNotMatch(formatCurrency(1200, 'en'), /EGP/)
    // An explicit currency always wins; garbage is ignored.
    assert.equal(currencyParts(1200, 'en', 'AED').currency, 'AED')
    setActiveCurrency('nope')
    assert.equal(getActiveCurrency(), 'SAR')
  } finally {
    setActiveCurrency('EGP')
  }
  assert.equal(currencyOfCommerce({ currency: 'aed' }), 'AED')
  assert.equal(currencyOfCommerce({ currency: 'x' }), 'EGP')
  assert.equal(currencyOfCommerce(null), 'EGP')
})
