import { createHash } from 'crypto';

/**
 * Pure rules of the invite programme («هات زميلك», growth item 4). The service wires them to the
 * database and the wallet; everything that decides money or review lives here so it can be tested.
 */

/** No 0/O/1/I/L: a code is read aloud and typed from a screenshot. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 7;

export const REFERRAL_STATUS = ['PENDING', 'FLAGGED', 'REWARDED', 'CAPPED', 'NO_REWARD', 'HELD', 'REJECTED'] as const;
export type ReferralStatus = (typeof REFERRAL_STATUS)[number];

export const SETTING_KEYS = {
  enabled: 'referral.enabled',
  rewardAmounts: 'referral.rewardAmounts',
  monthlyCap: 'referral.monthlyCap',
  withdrawable: 'referral.withdrawable',
  flagSameDevice: 'referral.flagSameDevice',
  qualifyOn: 'referral.qualifyOn',
  qualifyWithinDays: 'referral.qualifyWithinDays',
} as const;

/**
 * What counts as the invited person's «first completed order» (setting referral.qualifyOn):
 * DEAL = they chose an offer on their part request (revealed the trader's contact), or, for an
 * invited trader, a customer chose their offer; DELIVERED = a store order of theirs was delivered;
 * EITHER = whichever happens first.
 */
export const QUALIFY_ON = ['DEAL', 'DELIVERED', 'EITHER'] as const;
export type QualifyOn = (typeof QUALIFY_ON)[number];

export function parseQualifyOn(raw: string | null | undefined): QualifyOn {
  const v = String(raw ?? '').trim().toUpperCase();
  return (QUALIFY_ON as readonly string[]).includes(v) ? (v as QualifyOn) : 'EITHER';
}

/** Has the invited account completed its first order, by the configured definition? */
export function isQualified(on: QualifyOn, done: { deal: boolean; delivered: boolean }): boolean {
  if (on === 'DEAL') return done.deal;
  if (on === 'DELIVERED') return done.delivered;
  return done.deal || done.delivered;
}

export function makeReferralCode(random: (n: number) => number = (n) => Math.floor(Math.random() * n)): string {
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[random(CODE_ALPHABET.length)];
  return out;
}

export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(code) ? code : null;
}

const sha = (text: string) => createHash('sha256').update(text).digest('hex');

/** One key per phone number, whatever its formatting. */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = String(phone ?? '').replace(/\D/g, '').replace(/^0+/, '');
  return digits.length >= 7 ? sha(`phone:${digits}`) : null;
}

/**
 * A device key for the review queue only (never shown). The random install id the app / website
 * keeps (`deviceId`) wins; without it, a coarse network+browser key.
 */
export function deviceKey(ip: string | null | undefined, userAgent: string | null | undefined, deviceId?: string | null): string | null {
  const id = String(deviceId ?? '').trim();
  if (/^[A-Za-z0-9_-]{8,64}$/.test(id)) return sha(`install:${id}`).slice(0, 32);
  const a = String(ip ?? '').trim();
  const b = String(userAgent ?? '').trim().slice(0, 200);
  if (!a && !b) return null;
  return sha(`device:${a}|${b}`).slice(0, 32);
}

/** The reward for a country: a positive finite number from the settings JSON, else null (no reward). */
export function rewardFor(amounts: unknown, countryCode: string | null | undefined): number | null {
  if (!amounts || typeof amounts !== 'object' || !countryCode) return null;
  const raw = (amounts as Record<string, unknown>)[countryCode.toUpperCase()];
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) return null;
  return Math.round(n * 100) / 100;
}

export function parseAmounts(raw: string | null | undefined): Record<string, number> {
  try {
    const parsed = JSON.parse(raw || '{}');
    const out: Record<string, number> = {};
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        const n = rewardFor({ [k.toUpperCase()]: v }, k);
        if (n !== null && /^[A-Za-z]{2}$/.test(k)) out[k.toUpperCase()] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** First moment (UTC) of the calendar month holding `now`. */
export function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export interface PayoutInput {
  enabled: boolean;
  /** Reward for the inviter's country (null = none set). */
  amount: number | null;
  rewardedThisMonth: number;
  monthlyCap: number;
  /** The inviter's wallet currency vs the currency of their country. */
  walletCurrency: string | null;
  countryCurrency: string | null;
  /** An admin looked at it and said yes: the monthly cap and the review flag no longer apply. */
  adminApproved?: boolean;
}

export type PayoutDecision =
  | { action: 'PAY'; amount: number }
  | { action: 'STOP'; status: Exclude<ReferralStatus, 'REWARDED' | 'PENDING' | 'FLAGGED' | 'REJECTED'> | 'PENDING' };

/** What to do when an invited account has made its first request (and was not flagged). */
export function decidePayout(i: PayoutInput): PayoutDecision {
  if (!i.enabled && !i.adminApproved) return { action: 'STOP', status: 'PENDING' };
  if (i.amount === null) return { action: 'STOP', status: 'NO_REWARD' };
  if (!i.adminApproved && i.rewardedThisMonth >= i.monthlyCap) return { action: 'STOP', status: 'CAPPED' };
  if (i.walletCurrency && i.countryCurrency && i.walletCurrency !== i.countryCurrency) return { action: 'STOP', status: 'HELD' };
  return { action: 'PAY', amount: i.amount };
}

/** Should a new sign-up be held for review? `sameDeviceOthers` = other invited accounts with the same device key. */
export function flagReason(opts: { flagSameDevice: boolean; sameDeviceOthers: number; samePhoneAsReferrer: boolean }): string | null {
  if (opts.samePhoneAsReferrer) return 'SELF_REFERRAL';
  if (opts.flagSameDevice && opts.sameDeviceOthers > 0) return 'SAME_DEVICE';
  return null;
}

/**
 * Wallet money a withdrawal may take. Referral credit is spent last, so with `referral.withdrawable` off
 * the withdrawable part is the balance minus everything ever credited as a reward (never below 0).
 */
export function withdrawableBalance(balance: number, referralCredited: number, withdrawable: boolean): number {
  if (withdrawable) return balance;
  return Math.max(0, Math.round((balance - referralCredited) * 100) / 100);
}

export function shareText(locale: 'ar' | 'en', code: string, url: string): string {
  return locale === 'en'
    ? `Join me on Montra, the marketplace for elevator parts and technicians. Use my code ${code}: ${url}`
    : `انضم لي على مونترا، سوق قطع غيار المصاعد والفنيين. استخدم كودي ${code}: ${url}`;
}

export const whatsappShareLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** «Ahmed» → «A…», phone → «••• 1234»: enough for the inviter to recognise a friend, nothing more. */
export function maskInvitee(name: string | null | undefined, phone: string | null | undefined): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  const tail = digits.length >= 4 ? `••• ${digits.slice(-4)}` : '';
  const first = String(name ?? '').trim().split(/\s+/)[0] ?? '';
  return [first, tail].filter(Boolean).join(' ') || '•••';
}
