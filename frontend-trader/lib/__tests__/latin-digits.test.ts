import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toLatinDigits } from '../latin-digits'

test('turns Arabic-Indic and Persian digits into Western ones', () => {
  assert.equal(toLatinDigits('١٢٣٤٥٦٧٨٩٠'), '1234567890')
  assert.equal(toLatinDigits('۴۵۰'), '450')
})

test('maps the Arabic decimal and thousands marks', () => {
  assert.equal(toLatinDigits('١٬٢٥٠٫٥'), '1,250.5')
  assert.equal(toLatinDigits('٣،٠٠٠'), '3,000')
})

test('leaves Western input untouched', () => {
  assert.equal(toLatinDigits('1,250.50'), '1,250.50')
})
