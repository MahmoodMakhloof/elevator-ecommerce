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

/** Replaces contact details in `text` with `placeholder`. Null/empty stays as is. */
export function maskContacts(text: string, placeholder = CONTACT_HIDDEN_AR): MaskResult {
  if (!text) return { text, masked: false };
  let masked = false;
  let out = text.replace(LINK, () => {
    masked = true;
    return placeholder;
  });
  out = out.replace(EMAIL, () => {
    masked = true;
    return placeholder;
  });
  out = out.replace(DIGIT_RUN, (run: string, offset: number, whole: string) => {
    if (!looksLikePhone(run, whole.slice(0, offset))) return run;
    masked = true;
    return placeholder;
  });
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
