/**
 * Text helpers for the storefront's typo-tolerant search.
 *
 * Customers type part names the way they say them: "قلون" or "كلون" for
 * "كالون", "ماتور" for "موتور", with or without hamzas, taa marbuta or the
 * definite article. Matching on the raw text misses all of those, so both the
 * query and the catalogue go through the same two folds:
 *
 * - `normalizeSearchText` — orthographic variants that never change meaning
 *   (hamza seats, ة/ه, ى/ي, diacritics, tatweel, digits, case, punctuation).
 * - `skeleton` — a looser per-word fold for spelling-by-ear: letters Egyptians
 *   pronounce alike collapse together, long vowels and doubled letters drop.
 *   Two words with the same skeleton are treated as the same word.
 */

const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

const LETTER_FOLDS: Record<string, string> = {
  'أ': 'ا',
  'إ': 'ا',
  'آ': 'ا',
  'ٱ': 'ا',
  'ة': 'ه',
  'ى': 'ي',
  'ؤ': 'و',
  'ئ': 'ي',
  '٫': '.',
};

/** Letters spoken alike in Egyptian Arabic, folded to one representative. */
const SOUND_FOLDS: Record<string, string> = {
  'ق': 'ك',
  'ث': 'س',
  'ص': 'س',
  'ذ': 'ز',
  'ظ': 'ض',
};
// Deliberately not ط→ت: it buys little and makes "المطور" (improved) a
// spelling of "موتور" (motor).

/** Long vowels and hamza: dropped from a skeleton except as the first letter. */
const DROPPABLE = new Set(['ا', 'و', 'ي', 'ء', 'a', 'e', 'i', 'o', 'u']);

function foldDigit(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
  return ch;
}

export function normalizeSearchText(text: string | null | undefined): string {
  if (!text) return '';
  let out = '';
  for (const ch of text.toLowerCase().replace(DIACRITICS, '')) {
    out += LETTER_FOLDS[ch] ?? foldDigit(ch);
  }
  return out
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ') // keep "6.5", drop sentence dots
    // "VVVF4", "630كجم", "ATV320": split digits from letters so the model
    // number and the unit are each searchable on their own.
    .replace(/(\d)(?=[^\d\s.])/g, '$1 ')
    .replace(/([^\d\s.])(?=\d)/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchTokens(text: string | null | undefined): string[] {
  const normalized = normalizeSearchText(text);
  return normalized ? normalized.split(' ') : [];
}

/**
 * The definite article off ONE normalised word, but only where enough word is
 * left after it — "اله" or "الو" are the word itself.
 */
export function stripArticle(word: string): string {
  return word.length >= 5 && word.startsWith('ال') ? word.slice(2) : word;
}

/** ONE normalised word with its article dropped and alike-sounding letters folded. */
export function foldSounds(word: string): string {
  let out = '';
  for (const ch of stripArticle(word)) out += SOUND_FOLDS[ch] ?? ch;
  return out;
}

/** Skeleton of ONE already-normalised word. */
export function skeleton(word: string): string {
  const w = foldSounds(word);
  let out = '';
  for (let i = 0; i < w.length; i++) {
    const ch = w[i];
    if (i > 0 && DROPPABLE.has(ch)) continue;
    if (out.length > 0 && out[out.length - 1] === ch) continue;
    out += ch;
  }
  return out;
}

/** Levenshtein distance. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * How many typos a word of this length may carry and still be corrected.
 * Three-letter words get none: every one of them is a typo away from dozens
 * of others, so "correcting" them would mostly guess wrong.
 */
export function maxTypoDistance(word: string): number {
  if (word.length <= 3) return 0;
  if (word.length <= 6) return 1;
  return 2;
}
