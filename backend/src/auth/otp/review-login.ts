/**
 * Store review / demo sign-in (App Store Connect and Google Play reviewers).
 *
 * REVIEW_LOGIN_PHONES — comma-separated E.164 numbers ("+201000000001,+966500000001")
 * REVIEW_LOGIN_CODE   — the fixed 6-digit code those numbers accept
 *
 * Active only when BOTH are set and valid. A review number never gets a
 * WhatsApp/SMS message: the stored code is the fixed one, and verification
 * goes through the normal path (same 60 s resend, 5 per hour, 5 attempts per
 * code), so the fixed code cannot be brute-forced faster than any other.
 * Every use is logged by PhoneAuthService.
 *
 * No dependencies: unit-testable without Nest.
 */

export interface ReviewLogin {
  phones: ReadonlySet<string>;
  code: string;
}

const E164 = /^\+[1-9]\d{7,14}$/;

/** null when unset or misconfigured (a bad value never half-enables it). */
export function readReviewLogin(env: NodeJS.ProcessEnv = process.env): ReviewLogin | null {
  const rawPhones = (env.REVIEW_LOGIN_PHONES ?? '').trim();
  const code = (env.REVIEW_LOGIN_CODE ?? '').trim();
  if (!rawPhones || !code) return null;
  if (!/^\d{6}$/.test(code)) return null;
  const phones = rawPhones
    .split(',')
    .map((p) => p.replace(/[\s()-]/g, ''))
    .filter(Boolean);
  if (phones.length === 0 || phones.some((p) => !E164.test(p))) return null;
  return { phones: new Set(phones), code };
}

export function isReviewPhone(config: ReviewLogin | null, phone: string): boolean {
  return !!config && config.phones.has(phone);
}

/** "+201000000001" → "+20•••••0001" for logs. */
export function maskPhone(phone: string): string {
  if (phone.length <= 7) return '•••';
  return `${phone.slice(0, 3)}${'•'.repeat(Math.max(phone.length - 7, 3))}${phone.slice(-4)}`;
}
