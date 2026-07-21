import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stripTrailingUnits, toEnglishName, translateName, translateTerm } from '../glossary'

const hasArabic = (s: string): boolean => /[؀-ۿ]/.test(s)

test('translateTerm maps known elevator part terms', () => {
  assert.equal(translateTerm('سلك'), 'Wire')
  assert.equal(translateTerm('ماكينة'), 'Traction Machine')
  assert.equal(translateTerm('كونتاكتور'), 'Contactor')
})

test('translateTerm returns null for unknown terms', () => {
  assert.equal(translateTerm('كلمةغيرمعروفة'), null)
})

test('translateName translates a multi-word Arabic name', () => {
  assert.equal(translateName('لفة سلك'), 'Roll Wire')
})

test('translateName preserves latin tokens and numbers verbatim', () => {
  assert.equal(translateName('كونتاكتور Fuji 25'), 'Contactor Fuji 25')
})

test('translateName keeps untranslatable arabic tokens rather than dropping them', () => {
  const out = translateName('سلك كلمةغيرمعروفة')
  assert.ok(out.startsWith('Wire'))
  assert.ok(out.includes('كلمةغيرمعروفة'))
})

test('translateName romanises unknown arabic tokens when romanise is requested', () => {
  const out = translateName('سلك كلمةغيرمعروفة', { romanise: true })
  assert.ok(out.startsWith('Wire'))
  assert.ok(!hasArabic(out))
})

test('stripTrailingUnits removes a single dangling unit word', () => {
  assert.equal(stripTrailingUnits('لفة سلك مم'), 'لفة سلك')
})

test('stripTrailingUnits removes multiple dangling unit words', () => {
  assert.equal(stripTrailingUnits('ماكينة مصعد سيكور حصان كجم'), 'ماكينة مصعد سيكور')
})

test('stripTrailingUnits leaves names with no trailing unit unchanged', () => {
  assert.equal(stripTrailingUnits('كونتاكتور'), 'كونتاكتور')
})

test('toEnglishName produces pure-latin output with no dangling unit word', () => {
  const out = toEnglishName('لفة سلك مم')
  assert.equal(out, 'Roll Wire')
  assert.ok(!hasArabic(out))
})
