/**
 * Daily caps on WhatsApp OTP codes: every code is a paid WhatsApp
 * authentication message, so a script cycling through numbers (or hammering
 * one) must not be able to run up the bill.
 *
 *  - per phone: OTP_MAX_PER_PHONE_PER_DAY codes in a rolling 24 h (default 10;
 *    the hourly limit of 5 in phone-otp.util.ts still applies);
 *  - global:   OTP_MAX_GLOBAL_PER_DAY codes in a rolling 24 h across all
 *    numbers (default 5000). Hitting it pauses phone sign-in for everyone and
 *    is logged as an error so someone looks at it.
 * 0 disables a cap.
 */

export interface OtpCaps {
  perPhonePerDay: number;
  globalPerDay: number;
}

const int = (v: string | undefined, def: number) => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : def;
};

export function otpCaps(env: NodeJS.ProcessEnv = process.env): OtpCaps {
  return {
    perPhonePerDay: int(env.OTP_MAX_PER_PHONE_PER_DAY, 10),
    globalPerDay: int(env.OTP_MAX_GLOBAL_PER_DAY, 5000),
  };
}

export type OtpCapHit = 'PHONE' | 'GLOBAL' | null;

/** Which cap one more code would exceed, given the codes sent in the last 24 h. */
export function otpCapHit(sent: { phone: number; global: number }, caps: OtpCaps): OtpCapHit {
  if (caps.perPhonePerDay > 0 && sent.phone >= caps.perPhonePerDay) return 'PHONE';
  if (caps.globalPerDay > 0 && sent.global >= caps.globalPerDay) return 'GLOBAL';
  return null;
}
