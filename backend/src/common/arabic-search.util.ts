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

/**
 * Words a buyer wraps around the part name ("بكام كارت حسين", "اسعار
 * كونتاكتور"). Product names never contain them, so requiring them would
 * empty the result. Stored normalised (see `normalizeSearchText`).
 */
const FILLER_WORDS = new Set([
  'سعر', 'اسعار', 'السعر', 'الاسعار', 'بكام', 'كام', 'ثمن', 'تمن', 'شراء', 'اشتري',
  'للبيع', 'بيع', 'عايز', 'محتاج', 'مطلوب', 'ارخص', 'افضل', 'احسن', 'في', 'من',
  'مصر', 'القاهره', 'price', 'prices', 'buy', 'cost',
]);

/**
 * The generic word for the lift itself. Nearly every product is "for a lift",
 * so next to a real part name it filters by accident (names omit it); alone it
 * means "browse the lift catalogue".
 */
const LIFT_WORDS = new Set([
  'مصعد', 'المصعد', 'مصاعد', 'المصاعد', 'اسانسير', 'الاسانسير', 'اسانسيرات',
  'اصانصير', 'اسنسير', 'elevator', 'elevators', 'lift', 'lifts',
]);

/**
 * What the workshop calls a part → the word our catalogue names it with.
 * Checked on the live catalogue (1,195 parts, 2026-12-24): «موتور 10 حصان» found engine oil and
 * «واير 8 مم» a wireless remote, because the machines are named «ماكينة» and the ropes «حبل».
 * Add a word only after checking what it finds there.
 */
const WORKSHOP_WORDS: ReadonlyMap<string, string> = new Map(
  (
    [
      ['موتور ماتور مواتير محرك', 'ماكينة'],
      ['واير وير', 'حبل'],
      ['سكة سكك قضيب قضبان دلائل', 'دليل'],
      ['جفرنير جفرنور جافرنير جفرنر حاكم', 'منظم'],
      ['كارتة بورد بوردة بوردات كروت', 'كارت'],
      ['قفل أقفال كوالين', 'كالون'],
      ['بافر مصد', 'سوستة'],
      ['ثقل أثقال', 'تقل'],
      ['رسكيو ريسكيو', 'طوارئ'],
      ['درايف درايفر', 'انفرتر'],
      ['محول محولات', 'ترانس'],
      ['بريكر بريكرات', 'قاطع'],
      ['شاشة', 'مبين'],
      ['زراير', 'زرار'],
      ['فلات', 'مرن'],
      ['بكرة بكر طارات', 'طارة'],
      ['ريليه ريليهات', 'ريلاي'],
      ['كونتاكتورات', 'كونتاكتور'],
      ['انفرترات', 'انفرتر'],
      ['بطاريات', 'بطارية'],
      ['بوتونيرات', 'بوتونيرة'],
      ['قواطع', 'قاطع'],
      ['ماكينات', 'ماكينة'],
      ['كابلات', 'كابل'],
      ['أبواب', 'باب'],
      ['كراسي', 'كرسي'],
      ['أسلاك', 'سلك'],
      ['كامات', 'كامة'],
      ['مفاتيح', 'مفتاح'],
    ] as const
  ).flatMap(([said, named]) => said.split(' ').map((w) => [normalizeSearchText(w), normalizeSearchText(named)] as [string, string])),
);

/** The same for a pair of words that mean one part together. */
const WORKSHOP_PAIRS: ReadonlyArray<[RegExp, string]> = [
  [/(?:^| )سلك (?:ال)?جر(?= |$)/g, ' حبل'],
  [/(?:^| )(?:جايد شوز|شوز)(?= |$)/g, ' طقم كرسي'],
];

/** The catalogue's word for ONE normalised query word, or null when it needs none. */
export const catalogueWord = (word: string): string | null => WORKSHOP_WORDS.get(word) ?? WORKSHOP_WORDS.get(stripArticle(word)) ?? null;

/** A query's words, with the pairs the workshop says as one part turned into the catalogue's name. */
export const queryTokens = (query: string): string[] =>
  searchTokens(WORKSHOP_PAIRS.reduce((text, [said, named]) => text.replace(said, named), normalizeSearchText(query)));

/**
 * Query words without the filler. Falls back to the original words when the
 * query is nothing but filler, so "اسانسير" alone still searches something.
 */
export function meaningfulTokens(tokens: string[]): string[] {
  const kept = tokens.filter((t) => !FILLER_WORDS.has(t) && !LIFT_WORDS.has(t));
  if (kept.length) return kept;
  const lift = tokens.find((t) => LIFT_WORDS.has(t));
  return lift ? ['مصعد'] : tokens;
}
