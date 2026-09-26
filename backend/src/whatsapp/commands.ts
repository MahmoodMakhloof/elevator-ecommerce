/** Pure parsing of the few text commands the WhatsApp channel understands. */

import { randomInt } from 'crypto';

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

/**
 * Link-code alphabet: upper-case letters and digits minus the look-alikes
 * (0/O, 1/I/L) so a trader can read it off a screen and type it without error.
 * 31^8 ≈ 8.5e11 codes — unguessable within the per-phone attempt cap.
 */
export const LINK_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LINK_CODE_LENGTH = 8;

/** A fresh link code from a CSPRNG (never Math.random). */
export function generateLinkCode(): string {
  let out = '';
  for (let i = 0; i < LINK_CODE_LENGTH; i++) out += LINK_CODE_ALPHABET[randomInt(0, LINK_CODE_ALPHABET.length)];
  return out;
}

/** `montra-k7qx4mpa` → `K7QX4MPA`. Exactly 8 code characters, case-insensitive. */
export function extractLinkCode(text: string | null | undefined): string | null {
  const m = /MONTRA[\s\-_]*([A-Z0-9]{8})(?![A-Z0-9])/i.exec(normalizeDigits(text ?? ''));
  return m ? m[1].toUpperCase() : null;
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
