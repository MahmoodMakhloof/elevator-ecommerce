import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeArabic, splitSegments, toEnglish, tokenize } from '../lexicon'

const hasArabic = (s: string): boolean => /[؀-ۿ]/.test(s)

test('normalizeArabic folds the spelling variants the source mixes', () => {
  assert.equal(normalizeArabic('إيطالي'), normalizeArabic('ايطالى'))
  assert.equal(normalizeArabic('كامة'), normalizeArabic('كامه'))
  assert.equal(normalizeArabic('نـصـف'), 'نصف')
})

test('tokenize separates digits glued to Arabic words', () => {
  assert.deepEqual(tokenize('100سم'), ['100', 'سم'])
  assert.deepEqual(tokenize('10حصان'), ['10', 'حصان'])
})

test('tokenize keeps a model code intact', () => {
  assert.deepEqual(tokenize('ATV320U11N4C'), ['ATV320U11N4C'])
  assert.deepEqual(tokenize('DR-100/70'), ['DR-100/70'])
})

test('tokenize treats a hyphen glued to an Arabic word as a separator', () => {
  assert.deepEqual(tokenize('فولت-12480'), ['فولت', '12480'])
})

test('splitSegments preserves a numeric range rather than splitting on its dash', () => {
  assert.deepEqual(splitSegments('أوفرلود 7 - 11 ميتسوبيشي'), ['أوفرلود 7-11 ميتسوبيشي'])
})

test('toEnglish renders a compound rather than translating it word by word', () => {
  // "باب خارجي" is a landing door, not an "external door".
  assert.match(toEnglish('باب خارجي فيرميتور 70 سم').english, /^Landing Door Fermator 70 cm$/)
  assert.match(toEnglish('كنترول طعام').english, /^Dumbwaiter Controller$/)
})

test('toEnglish renders "كيلو وات" as kW, not "kg W"', () => {
  assert.match(toEnglish('انفرتر 11 كيلو وات').english, /11 kW/)
})

test('toEnglish formats qualifiers after the head noun', () => {
  assert.equal(
    toEnglish('باب HAS تركي 70 سم - فورجيه - شمال - أبيض').english,
    'Door HAS Turkish 70 cm — Wrought Iron, Left Opening, White',
  )
})

test('toEnglish drops a brand the source restated in Latin script', () => {
  assert.equal(toEnglish('ماكينة مونتناري 30 حصان Montanari').english, 'Traction Machine Montanari 30 HP')
  assert.equal(
    toEnglish('باب دور لايف DOOR LIFE تركي 80 سم').english,
    'Door Doorlife Turkish 80 cm',
  )
})

test('toEnglish never emits Arabic script for any corpus term', () => {
  for (const name of ['حجر صاروخ 9 بوصة', 'قطع غيار أبواب أتوماتيك', 'دليل 16 مم إيطالي مرازي']) {
    assert.equal(hasArabic(toEnglish(name).english), false, name)
  }
})

test('toEnglish reports an unknown token instead of romanising it', () => {
  const result = toEnglish('كلمةغيرمعروفةتماما 5 مم')
  assert.deepEqual(result.unresolved, ['كلمةغيرمعروفةتماما'])
  // The rest still translates, so the caller can see exactly what is missing.
  assert.equal(result.english, '5 mm')
})
