import { test } from 'node:test'
import assert from 'node:assert/strict'
import { translateName, translateTerm } from '../glossary'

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
