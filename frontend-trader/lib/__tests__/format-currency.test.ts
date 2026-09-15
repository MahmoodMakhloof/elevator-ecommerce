import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatCurrency } from '../utils'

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
