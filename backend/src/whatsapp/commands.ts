/** Pure parsing of the few text commands the WhatsApp channel understands. */

const DIGIT_MAP: Record<string, string> = {};
'٠١٢٣٤٥٦٧٨٩'.split('').forEach((d, i) => (DIGIT_MAP[d] = String(i)));
'۰۱۲۳۴۵۶۷۸۹'.split('').forEach((d, i) => (DIGIT_MAP[d] = String(i)));

export function normalizeDigits(s: string): string {
  return String(s ?? '').replace(/[٠-٩۰-۹]/g, (d) => DIGIT_MAP[d] ?? d);
}

export const LINK_CODE_PREFIX = 'MONTRA-';

export function formatLinkCode(code: string): string {
  return `${LINK_CODE_PREFIX}${code}`;
}

/** `MONTRA-482913` → `482913`. */
export function extractLinkCode(text: string | null | undefined): string | null {
  const m = /MONTRA[\s\-_]*(\d{6})(?!\d)/i.exec(normalizeDigits(text ?? ''));
  return m ? m[1] : null;
}

function bare(text: string): string {
  return String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s.!؟?،,…]+/g, ' ')
    .trim();
}

const OPT_OUT_WORDS = new Set(['إيقاف', 'ايقاف', 'أيقاف', 'stop']);

/** The whole message is the opt-out word — never a sentence that contains it. */
export function isOptOut(text: string | null | undefined): boolean {
  return OPT_OUT_WORDS.has(bare(text ?? ''));
}

export function isHandoffRequest(text: string | null | undefined): boolean {
  const t = String(text ?? '');
  if (!t.trim()) return false;
  if (t.includes('موظف') || t.includes('خدمة العملاء')) return true;
  return /\b(agent|human)\b/i.test(t);
}

/** Personal chats only: phone JIDs (`@c.us`) and LIDs (`@lid`). */
export function isSupportedChat(chatId: string | null | undefined): boolean {
  if (!chatId) return false;
  return /^[0-9]+@(c\.us|lid)$/.test(chatId);
}
