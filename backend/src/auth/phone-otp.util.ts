import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { getJwtSecret } from '../common/config/jwt.config';

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 5 * 60_000;
/** Wrong guesses allowed on one code before it is burned. */
export const OTP_MAX_ATTEMPTS = 5;
/** A new code for the same phone no sooner than this. */
export const OTP_RESEND_MS = 60_000;
/** Codes per phone per rolling hour (WhatsApp templates cost money, and this bounds SMS-pumping style abuse). */
export const OTP_MAX_PER_HOUR = 5;

export function generateOtp(): string {
  return String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
}

/** Keyed hash so a leaked table cannot be brute-forced offline in a million tries. */
export function hashOtp(phone: string, code: string): string {
  return createHmac('sha256', getJwtSecret()).update(`otp:${phone}:${code}`).digest('hex');
}

export function otpMatches(phone: string, code: string, storedHash: string): boolean {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const a = Buffer.from(hashOtp(phone, code), 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** 01098765432 → 201098765432@c.us */
export function chatIdForEgyptianMobile(mobile: string): string {
  return `20${mobile.replace(/^0/, '')}@c.us`;
}
