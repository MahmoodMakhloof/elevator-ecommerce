// Run: node --experimental-strip-types --test mobile/packages/core/src/codes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepCodes } from './codes.ts';

const J = '\u2060';

test('a code in a sentence does not break after its hyphen', () => {
  assert.equal(keepCodes('برج سكني (TN-TH7VBV) — عدد العروض: 2'), `برج سكني (TN${J}-${J}TH7VBV) — عدد العروض: 2`);
  assert.equal(keepCodes('PR-ABC123 و SJ-Y5SYHK'), `PR${J}-${J}ABC123 و SJ${J}-${J}Y5SYHK`);
});

test('words and numbers with a hyphen stay as they are', () => {
  for (const s of ['A-1', 'KONE-like', '10-20', 'عرض — سعر', '']) assert.equal(keepCodes(s), s);
});
