/**
 * Hides phone numbers, WhatsApp/Telegram links and e-mails that one side typed
 * into free text (request title/description, offer note/labels) from the other
 * side until the customer taps "contact". The original text is stored as typed;
 * masking happens on read, so admins and the author always see the original.
 *
 * Rules (kept simple on purpose, so they are explainable to a trader whose
 * text got masked):
 *  - links to wa.me / whatsapp.com / t.me / telegram.me, `tel:` and
 *    `whatsapp://` URLs: always masked;
 *  - e-mail addresses: always masked;
 *  - digit runs (Western, Arabic-Indic ٠-٩ or Persian ۰-۹ digits; spaces,
 *    hyphens, dots-free) are masked when they look like a phone:
 *      · 9+ digits written as one block ("01012345678", "966551234567"), or
 *      · 9+ digits split by spaces/hyphens/brackets when the run starts with
 *        "+", "00" or "0", or every group is a single digit ("0 1 0 1 …"), or
 *      · 8+ digits starting with "+" or "00" (Gulf numbers), or
 *      · 7+ digits right after a contact word (واتساب، جوال، اتصل، call, phone…;
 *        not "رقم" alone: "رقم القطعة" is a part number).
 *    Prices ("85000", "12,500,000"), sizes ("800 900 1000") and part numbers
 *    glued to Latin letters ("KM51006123") are left alone.
 *
 * STRICT mode (`{ strict: true }`, the managed market's chat and offer texts, where nothing may
 * leave the platform) adds, on top of the rules above:
 *  - any URL (http(s)://, www., bare domains such as shop.com/x) and «name at gmail dot com»;
 *  - @handles ("@ahmed_parts");
 *  - the names of off-platform channels (واتساب، تيليجرام، whatsapp, telegram, viber, signal, imo…);
 *  - dots, slashes, underscores and stars as digit separators ("010.1234.5678", "010/1234/5678");
 *  - Egyptian/Gulf country-code numbers written in groups without a "+" ("20 10 1234 5678");
 *  - digits written as words, Arabic or English, alone or mixed with digits
 *    ("صفر واحد صفر ١ ٢ ثلاثة…", "zero one zero…"): 7+ digit-tokens in a row with at least one word.
 *    A single «ثلاثة» or «3 قطع» is never touched.
 */

const D = '[0-9\\u0660-\\u0669\\u06F0-\\u06F9]';
/** Separators people put inside phone numbers. No comma or dot: those are prices. */
const SEP = '[\\s\\u00a0\\u200e\\u200f\\u2066-\\u2069()\\-\\u2010-\\u2015]';
const DIGIT = new RegExp(D, 'g');
const ZERO = /^[0٠۰]/;

/** A run of at least 7 digits with up to 3 separator characters between digits. */
const DIGIT_RUN = new RegExp(`(?<![A-Za-z0-9\\u0660-\\u0669\\u06F0-\\u06F9])(?:\\+${SEP}{0,2})?${D}(?:${SEP}{0,3}${D}){6,}(?![A-Za-z0-9])`, 'g');
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const LINK =
  /(?:(?:https?:\/\/)?(?:www\.)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|web\.whatsapp\.com|whatsapp\.com|t\.me|telegram\.me)\/?[^\s]*|(?:tel|whatsapp|viber|sms):\/*[^\s]+)/gi;
/** Words that announce a number ("واتساب: 5512…", "call 5512…"), within the 20 characters before it. */
const CUE = /(واتس|واتساب|وتس|رقمي|موبايل|جوال|جوّال|هاتف|تليفون|تلفون|اتصل|كلمني|كلّمني|تواصل|whats ?app|whats|wa\b|phone|mobile|mob\b|tel\b|call|contact)/i;

export const CONTACT_HIDDEN_AR = '[رقم مخفي — استخدم زر التواصل]';

export function countDigits(s: string): number {
  return (s.match(DIGIT) ?? []).length;
}

/** Whether a digit run (as matched by DIGIT_RUN) is a phone number; `before` is the text just before it. */
export function looksLikePhone(run: string, before = ''): boolean {
  const digits = countDigits(run);
  const compact = run.replace(new RegExp(SEP, 'g'), '');
  const intl = compact.startsWith('+') || /^(?:00|٠٠|۰۰)/.test(compact);
  const grouped = compact.length !== run.length;
  if (intl && digits >= 8) return true;
  if (digits >= 9) {
    if (!grouped) return true;
    if (intl || ZERO.test(compact)) return true;
    // "0 1 0 1 2 3 4 5 6 7 8": every group one digit.
    const groups = run.split(new RegExp(`${SEP}+`)).filter(Boolean);
    if (groups.length >= 5 && groups.every((g) => countDigits(g) === 1)) return true;
  }
  if (digits >= 7 && CUE.test(before.slice(-20))) return true;
  return false;
}

export interface MaskResult {
  text: string;
  masked: boolean;
}

export type ContactKind = 'phone' | 'email' | 'link' | 'handle' | 'platform';
export interface ContactScan extends MaskResult {
  /** What was caught, each kind once (the admin list shows them). */
  kinds: ContactKind[];
}

/** Placeholder of the managed market's chat and offer texts. */
export const CHAT_MASKED_AR = '[محجوب]';

// ---- strict mode -------------------------------------------------------------------------------
/** Separators of a hidden number in strict mode: the legacy ones plus . / _ * | and the Arabic comma. */
const SEP_STRICT = '[\\s\\u00a0\\u200b-\\u200f\\u2066-\\u2069()\\-\\u2010-\\u2015./_*|\\u060c]';
const DIGIT_RUN_STRICT = new RegExp(
  `(?<![A-Za-z0-9\\u0660-\\u0669\\u06F0-\\u06F9])(?:\\+${SEP_STRICT}{0,2})?${D}(?:${SEP_STRICT}{0,3}${D}){6,}(?![A-Za-z0-9])`,
  'g',
);
const URL_ANY = /(?:https?:\/\/|www\.)[^\s]+|(?<![A-Za-z0-9@._-])[A-Za-z0-9][A-Za-z0-9-]*(?:\.[A-Za-z0-9-]+)*\.(?:com|net|org|io|me|co|app|ly|info|shop|store|online|site|link|eg|sa|ae|tk|xyz|gl|page)(?:\/[^\s]*)?(?![A-Za-z0-9])/gi;
const EMAIL_WORDS = /[A-Za-z0-9._%+-]+\s*(?:\(at\)|\[at\]|\bat\b|\(@\))\s*[A-Za-z0-9-]+\s*(?:\(dot\)|\[dot\]|\bdot\b)\s*[A-Za-z]{2,}/gi;
const HANDLE = /(?<![A-Za-z0-9_.@])@[A-Za-z][A-Za-z0-9_.]{2,}/g;
const PLATFORM = /(?:واتس\s?اب|واتساب|واتس|وتساب|الواتس|تيليجرام|تليجرام|تلغرام|تيلجرام|فايبر|سيجنال|ايمو|whats\s?app|telegram|viber|signal|\bimo\b|messenger|ماسنجر|ماسنجر|انستجرام|انستا|instagram|facebook|فيسبوك|فيس بوك)/gi;
const EG_GROUPED = /^(?:20|966|971|965|974|973|968)\d{8,11}$/;

/** Arabic letters folded so «ثلاثة / تلاته / ثلاثه» meet: no tashkeel/tatweel, ا for أإآ, ه for ة, ي for ى. */
function foldArabic(w: string): string {
  return w
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}
const DIGIT_WORDS = new Set(
  [
    'صفر', 'واحد', 'واحده', 'اتنين', 'اثنين', 'اثنان', 'اتنان', 'ثلاثه', 'تلاته', 'ثلاث', 'تلات', 'اربعه', 'اربع', 'خمسه', 'خمس',
    'سته', 'ست', 'سبعه', 'سبع', 'ثمانيه', 'تمانيه', 'تمنيه', 'ثماني', 'تمان', 'تسعه', 'تسع',
    'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  ].map(foldArabic),
);
const WORD_TOKEN = /[^\s\-.\u060c,/_*|()]+/g;

/** Digits a token stands for: a digit string counts its length, a digit word 1; anything else null. */
function tokenDigits(tok: string): { n: number; word: boolean } | null {
  if (new RegExp(`^${D}+$`).test(tok)) return { n: tok.length, word: false };
  const f = foldArabic(tok);
  if (DIGIT_WORDS.has(f)) return { n: 1, word: true };
  // «واحد وخمسة»: the Arabic conjunction glued to the next word.
  if (f.length > 3 && f.startsWith('و') && DIGIT_WORDS.has(f.slice(1))) return { n: 1, word: true };
  return null;
}

/** Replaces runs of 7+ digit tokens (at least one written as a word) in `text`. */
function maskSpelledNumbers(text: string, placeholder: string): { text: string; hit: boolean } {
  const toks = [...text.matchAll(WORD_TOKEN)].map((m) => ({ s: m.index as number, e: (m.index as number) + m[0].length, d: tokenDigits(m[0]) }));
  let out = '';
  let cursor = 0;
  let hit = false;
  for (let i = 0; i < toks.length; ) {
    if (!toks[i].d) {
      i++;
      continue;
    }
    let j = i;
    let n = 0;
    let word = false;
    while (j < toks.length && toks[j].d) {
      n += toks[j].d!.n;
      word = word || toks[j].d!.word;
      j++;
    }
    if (word && n >= 7) {
      out += text.slice(cursor, toks[i].s) + placeholder;
      cursor = toks[j - 1].e;
      hit = true;
    }
    i = j;
  }
  return { text: hit ? out + text.slice(cursor) : text, hit };
}

/** Strict-mode phone test of one digit run (see the header). */
function looksLikePhoneStrict(run: string, before: string): boolean {
  if (looksLikePhone(run, before)) return true;
  const compact = run.replace(new RegExp(SEP_STRICT, 'g'), '');
  const latin = compact.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0));
  const digits = countDigits(run);
  if (digits >= 9 && (compact.startsWith('+') || ZERO.test(compact) || /^(?:00|٠٠|۰۰)/.test(compact))) return true;
  if (digits >= 10 && digits <= 13 && EG_GROUPED.test(latin.replace(/\D/g, ''))) return true;
  if (digits >= 9) {
    const groups = run.split(new RegExp(`${SEP_STRICT}+`)).filter(Boolean);
    if (groups.length >= 5 && groups.every((g) => countDigits(g) === 1)) return true;
  }
  return false;
}

/**
 * Masks contact details in `text` and says what it caught. Legacy rules by default; `strict` for the
 * managed market (see the header). Null/empty stays as is.
 */
export function scanContacts(text: string, opts: { strict?: boolean; placeholder?: string } = {}): ContactScan {
  const placeholder = opts.placeholder ?? (opts.strict ? CHAT_MASKED_AR : CONTACT_HIDDEN_AR);
  if (!text) return { text, masked: false, kinds: [] };
  const kinds = new Set<ContactKind>();
  const sub = (re: RegExp, kind: ContactKind, src: string) =>
    src.replace(re, () => {
      kinds.add(kind);
      return placeholder;
    });
  let out = sub(LINK, 'link', text);
  out = sub(EMAIL, 'email', out);
  if (opts.strict) {
    out = sub(EMAIL_WORDS, 'email', out);
    out = sub(URL_ANY, 'link', out);
    out = sub(HANDLE, 'handle', out);
  }
  const run = opts.strict ? DIGIT_RUN_STRICT : DIGIT_RUN;
  out = out.replace(run, (r: string, offset: number, whole: string) => {
    const before = whole.slice(0, offset);
    if (!(opts.strict ? looksLikePhoneStrict(r, before) : looksLikePhone(r, before))) return r;
    kinds.add('phone');
    return placeholder;
  });
  if (opts.strict) {
    const spelled = maskSpelledNumbers(out, placeholder);
    if (spelled.hit) kinds.add('phone');
    out = spelled.text;
    out = sub(PLATFORM, 'platform', out);
  }
  return { text: out, masked: kinds.size > 0, kinds: [...kinds] };
}

/** Replaces contact details in `text` with `placeholder`. Null/empty stays as is. */
export function maskContacts(text: string, placeholder = CONTACT_HIDDEN_AR, opts: { strict?: boolean } = {}): MaskResult {
  const { text: out, masked } = scanContacts(text, { ...opts, placeholder });
  return { text: out, masked };
}

/** Null-safe helper for optional fields. */
export function maskText(text: string | null | undefined, placeholder = CONTACT_HIDDEN_AR): string | null {
  if (text == null) return text ?? null;
  return maskContacts(text, placeholder).text;
}

/** Whether a draft contains something that would be masked (composer hint). */
export function containsContact(text: string | null | undefined): boolean {
  return !!text && maskContacts(text).masked;
}
