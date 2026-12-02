/**
 * Rules of the used / surplus market (سوق المستعمل). Pure functions (no Nest,
 * no Prisma), so they are easy to test and to explain. Specs: used-policy.spec.ts.
 *
 *  - safety gating: listings in a safety-critical category wait for an admin
 *    before they are published, or are refused (admin setting);
 *  - anti-spam caps: the same for everyone (live listings, new posts a day);
 *  - expiry and renew;
 *  - masking of contact details in listing / wanted-ad text until a reveal;
 *  - wanted-ad matching (which sellers hear about a «مطلوب» ad).
 */
import { maskText } from '../open-market/contact-mask';

/** Safety words, for the admin hint on listings outside safety categories. */
export const SAFETY_SUBTYPES = ['GOVERNOR', 'SAFETY_GEAR', 'BRAKE', 'SUSPENSION_ROPES', 'BUFFER', 'DOOR_LOCK'] as const;
export type SafetySubtype = (typeof SAFETY_SUBTYPES)[number];

export const USED_CONDITIONS = ['WORKING_TESTED', 'NEEDS_SERVICE', 'FOR_PARTS', 'NEW_SURPLUS'] as const;
export type UsedConditionCode = (typeof USED_CONDITIONS)[number];

export const PRICE_MODES = ['FIXED', 'NEGOTIABLE'] as const;
export type PriceMode = (typeof PRICE_MODES)[number];

export const LISTING_STATUSES = ['PENDING_REVIEW', 'ACTIVE', 'RESERVED', 'SOLD', 'EXPIRED', 'REJECTED'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

/** Statuses that count towards a seller's cap of live listings. */
export const LIVE_STATUSES: ListingStatus[] = ['PENDING_REVIEW', 'ACTIVE', 'RESERVED'];
/** Statuses buyers can see in browse/search. */
export const PUBLIC_STATUSES: ListingStatus[] = ['ACTIVE', 'RESERVED'];

export const MIN_IMAGES = 1;
export const MAX_IMAGES = 10;
export const MAX_DOCUMENTS = 3;

// ── settings ────────────────────────────────────────────────────────────────

export const USED_SETTING_KEYS = {
  ENABLED: 'usedMarket.enabled',
  LISTING_DAYS: 'usedMarket.listingDays',
  MAX_ACTIVE: 'usedMarket.maxActive',
  POSTS_PER_DAY: 'usedMarket.postsPerDay',
  SAFETY_POLICY: 'usedMarket.safetyPolicy',
  WANTED_DAYS: 'usedMarket.wantedDays',
  WANTED_MAX_OPEN: 'usedMarket.wantedMaxOpen',
  WANTED_NOTIFY_MAX: 'usedMarket.wantedNotifyMax',
  REVEALS_PER_DAY: 'usedMarket.revealsPerDay',
  FEATURED_ENABLED: 'usedMarket.featuredEnabled',
  FEATURED_PRICE: 'usedMarket.featuredPrice',
  FEATURED_DAYS: 'usedMarket.featuredDays',
} as const;

/** APPROVAL: safety-category listings wait for an admin (default). BLOCK: they cannot be listed. */
export type SafetyPolicy = 'APPROVAL' | 'BLOCK';

export interface UsedSettings {
  enabled: boolean;
  listingDays: number;
  /** Live listings (pending, active, reserved) per account. */
  maxActive: number;
  /** New listings per account in 24 h (rolling). */
  postsPerDay: number;
  safetyPolicy: SafetyPolicy;
  wantedDays: number;
  wantedMaxOpen: number;
  wantedNotifyMax: number;
  revealsPerDay: number;
  featuredEnabled: boolean;
  featuredPrice: number;
  featuredDays: number;
}

const num = (v: string | undefined, def: number, min = 0, max = Number.MAX_SAFE_INTEGER) => {
  const n = Number(String(v ?? '').trim());
  if (String(v ?? '').trim() === '' || !Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.floor(n)));
};
const bool = (v: string | undefined, def: boolean) => {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === '') return def;
  return s === '1' || s === 'true' || s === 'yes';
};

export function validateSafetyPolicy(value: string): string | null {
  return ['APPROVAL', 'BLOCK'].includes(value.trim().toUpperCase()) ? null : 'القيمة يجب أن تكون APPROVAL أو BLOCK';
}

export function parseUsedSettings(values: Record<string, string | undefined>): UsedSettings {
  const k = USED_SETTING_KEYS;
  const policy = String(values[k.SAFETY_POLICY] ?? '').trim().toUpperCase();
  return {
    enabled: bool(values[k.ENABLED], true),
    listingDays: num(values[k.LISTING_DAYS], 60, 1, 365),
    maxActive: num(values[k.MAX_ACTIVE], 30, 1, 10000),
    postsPerDay: num(values[k.POSTS_PER_DAY], 10, 1, 1000),
    safetyPolicy: policy === 'BLOCK' ? 'BLOCK' : 'APPROVAL',
    wantedDays: num(values[k.WANTED_DAYS], 30, 1, 180),
    wantedMaxOpen: num(values[k.WANTED_MAX_OPEN], 5, 1, 100),
    wantedNotifyMax: num(values[k.WANTED_NOTIFY_MAX], 50, 1, 1000),
    revealsPerDay: num(values[k.REVEALS_PER_DAY], 30, 1, 1000),
    featuredEnabled: bool(values[k.FEATURED_ENABLED], false),
    featuredPrice: num(values[k.FEATURED_PRICE], 0, 0, 10_000_000),
    featuredDays: num(values[k.FEATURED_DAYS], 7, 1, 90),
  };
}

// ── safety ──────────────────────────────────────────────────────────────────

/**
 * Words that name a safety-critical part (Arabic workshop words included).
 * Only an admin hint now: a listing outside a safety category that uses one is
 * flagged in the admin list, but it is published at once (no friction).
 */
const SAFETY_WORDS: Array<[SafetySubtype, RegExp]> = [
  ['GOVERNOR', /(جافرن|جفرن|جافرنير|منظم\s*السرعة|منظّم\s*السرعة|\bgovernor\b|\bOSG\b)/i],
  ['SAFETY_GEAR', /(باراشوت|براشوت|باراشوط|جهاز\s*الأمان|جهاز\s*الامان|\bsafety\s*gear\b|\bparachute\b)/i],
  ['BRAKE', /(فرامل|فرملة|\bbrakes?\b)/i],
  ['SUSPENSION_ROPES', /(حبال\s*(?:التعليق|الجر|الصلب)|سلك\s*(?:الجر|التعليق)|\bsuspension\s*ropes?\b|\bhoist\s*ropes?\b|\bsteel\s*ropes?\b)/i],
  ['BUFFER', /(بافر|(?:^|[\s،,.(])مصد(?:ات)?(?=$|[\s،,.)])|\bbuffers?\b)/i],
  ['DOOR_LOCK', /(كالون|قفل\s*(?:الباب|الأبواب|الابواب)|\bdoor\s*locks?\b|\binterlocks?\b)/i],
];

/** The safety part a text mentions, or null. */
export function detectSafetySubtype(...texts: Array<string | null | undefined>): SafetySubtype | null {
  const text = texts.filter(Boolean).join(' \n ');
  if (!text) return null;
  for (const [subtype, re] of SAFETY_WORDS) if (re.test(text)) return subtype;
  return null;
}

export interface SafetyInput {
  /** The chosen category is marked safety-critical by the admin (safety components, ropes…). */
  categorySafety: boolean;
  title?: string | null;
  description?: string | null;
}

export type SafetyGate =
  | { allowed: false; code: 'SAFETY_BLOCKED' }
  | { allowed: true; critical: boolean; needsReview: boolean; flag: boolean };

/**
 * Publishing under the safety policy:
 *  - ordinary category → published at once; safety words in the text only set
 *    an admin flag (`flag`), they never hold the listing;
 *  - safety category, policy APPROVAL (default) → waits for an admin
 *    (PENDING_REVIEW); an inspection certificate is encouraged, not required;
 *  - safety category, policy BLOCK → refused (SAFETY_BLOCKED).
 */
export function safetyGate(l: SafetyInput, policy: SafetyPolicy): SafetyGate {
  if (!l.categorySafety) return { allowed: true, critical: false, needsReview: false, flag: !!detectSafetySubtype(l.title, l.description) };
  if (policy === 'BLOCK') return { allowed: false, code: 'SAFETY_BLOCKED' };
  return { allowed: true, critical: true, needsReview: true, flag: false };
}

/**
 * After an edit: a safety listing goes back to review when what the admin
 * approved changed (category, title, description, photos, documents).
 */
export function needsReReview(
  before: { safetyCritical: boolean; status: ListingStatus },
  changedFields: string[],
  nowCritical: boolean,
): boolean {
  if (!nowCritical) return false;
  if (!before.safetyCritical) return true;
  if (before.status === 'PENDING_REVIEW' || before.status === 'REJECTED') return true;
  const sensitive = new Set(['categoryId', 'title', 'description', 'documents', 'images']);
  return changedFields.some((f) => sensitive.has(f));
}

// ── sellers ─────────────────────────────────────────────────────────────────

export type SellerKind = 'TRADER' | 'FACTORY' | 'COMPANY' | 'TECHNICIAN' | 'INDIVIDUAL';

export interface SellerInput {
  role: string;
  isActive?: boolean;
  proType: 'TECHNICIAN' | 'COMPANY' | null;
  proVerifiedAt: Date | null;
  trader?: { isActive: boolean; isVerified: boolean; isCabinManufacturer?: boolean } | null;
  hasProviderProfile?: boolean;
}

/**
 * The badge shown next to a seller (display only; anyone may sell): an active
 * trader/factory account or an admin-verified technician/company is "verified".
 */
export function sellerBadge(s: SellerInput): { kind: SellerKind; verified: boolean } {
  const isTraderRole = s.role === 'TRADER' || s.role === 'CABIN_MANUFACTURER';
  if (isTraderRole && s.trader && s.trader.isActive) {
    return { kind: s.role === 'CABIN_MANUFACTURER' || s.trader.isCabinManufacturer ? 'FACTORY' : 'TRADER', verified: true };
  }
  if (s.proType && s.proVerifiedAt) return { kind: s.proType, verified: true };
  return { kind: 'INDIVIDUAL', verified: false };
}

export type CapBlock = 'USED_LISTING_CAP' | 'USED_DAILY_CAP';

/**
 * Anti-spam, the same for every account (no verification needed to sell):
 * at most `maxActive` live listings and `postsPerDay` new ones in 24 h.
 */
export function capBlock(live: number, postedLastDay: number, s: Pick<UsedSettings, 'maxActive' | 'postsPerDay'>): CapBlock | null {
  if (live >= s.maxActive) return 'USED_LISTING_CAP';
  if (postedLastDay >= s.postsPerDay) return 'USED_DAILY_CAP';
  return null;
}

/** Muted while mutedAt is set and mutedUntil is null (indefinite) or ahead. */
export function sellerMuted(row: { mutedAt: Date | null; mutedUntil: Date | null } | null | undefined, now = new Date()): boolean {
  return !!row?.mutedAt && (!row.mutedUntil || row.mutedUntil > now);
}

/** A short public name: company/trader name, else the first word of the person's name. */
export function sellerDisplayName(input: { traderName?: string | null; proCompanyName?: string | null; name?: string | null }): string {
  const company = input.traderName?.trim() || input.proCompanyName?.trim();
  if (company) return company;
  const first = String(input.name ?? '').trim().split(/\s+/)[0];
  return first || '—';
}

// ── expiry and status ───────────────────────────────────────────────────────

export const DAY_MS = 86_400_000;
/** A live listing may be renewed once it is this close to expiring. */
export const RENEW_WINDOW_DAYS = 7;
/** The seller is warned this long before expiry. */
export const EXPIRY_WARNING_DAYS = 3;

export function expiresAtFrom(now: Date, days: number): Date {
  return new Date(now.getTime() + days * DAY_MS);
}

/** Whether the scheduler should mark it EXPIRED now. */
export function isDueToExpire(l: { status: ListingStatus; expiresAt: Date }, now: Date): boolean {
  return (l.status === 'ACTIVE' || l.status === 'RESERVED') && l.expiresAt.getTime() <= now.getTime();
}

/** «إعادة النشر»: a sold or expired listing, or a live one within RENEW_WINDOW_DAYS of its expiry. */
export function canRenew(l: { status: ListingStatus; expiresAt: Date; hiddenAt?: Date | null }, now: Date): boolean {
  if (l.hiddenAt) return false;
  if (l.status === 'EXPIRED' || l.status === 'SOLD') return true;
  if (l.status === 'ACTIVE' || l.status === 'RESERVED') return l.expiresAt.getTime() - now.getTime() <= RENEW_WINDOW_DAYS * DAY_MS;
  return false;
}

/** Status changes the seller may make. */
export function sellerTransitionAllowed(from: ListingStatus, to: ListingStatus): boolean {
  const allowed: Partial<Record<ListingStatus, ListingStatus[]>> = {
    ACTIVE: ['RESERVED', 'SOLD'],
    RESERVED: ['ACTIVE', 'SOLD'],
  };
  return (allowed[from] ?? []).includes(to);
}

// ── price ───────────────────────────────────────────────────────────────────

export type PriceCheck = { ok: true; price: number } | { ok: false; code: 'PRICE_REQUIRED' | 'BAD_PRICE' };

/** A price is always required (FIXED, or NEGOTIABLE = «قابل للتفاوض»); rounded to the currency. */
export function normalizePrice(price: number | null | undefined, decimals = 2): PriceCheck {
  if (price == null || (price as unknown) === '') return { ok: false, code: 'PRICE_REQUIRED' };
  const n = Number(price);
  if (!Number.isFinite(n) || n <= 0 || n > 1e12) return { ok: false, code: 'BAD_PRICE' };
  const f = 10 ** Math.min(3, Math.max(0, decimals));
  return { ok: true, price: Math.round(n * f) / f };
}

// ── masking ─────────────────────────────────────────────────────────────────

export type Viewer = 'seller' | 'admin' | 'revealed' | 'other';

/**
 * Free text of a listing (title, description, brand, model) has contact
 * details masked for everybody who has not revealed the seller's contact;
 * the seller, admins and buyers after a reveal read it as typed.
 */
export function maskListingText<T extends { title: string; description: string | null; brand?: string | null; model?: string | null }>(
  l: T,
  viewer: Viewer,
  placeholder?: string,
): T & { contactMasked: boolean } {
  if (viewer !== 'other') return { ...l, contactMasked: false };
  const title = maskText(l.title, placeholder) ?? l.title;
  const description = maskText(l.description, placeholder);
  const brand = l.brand === undefined ? undefined : maskText(l.brand, placeholder);
  const model = l.model === undefined ? undefined : maskText(l.model, placeholder);
  const contactMasked = title !== l.title || description !== l.description || brand !== l.brand || model !== l.model;
  return { ...l, title, description, ...(brand !== undefined ? { brand } : {}), ...(model !== undefined ? { model } : {}), contactMasked };
}

// ── wanted ads ──────────────────────────────────────────────────────────────

export interface WantedAdInput {
  buyerUserId: string;
  countryCode: string;
  categoryId: string | null;
}

export interface SellerCandidate {
  userId: string;
  /** Countries the seller lists in or serves. */
  countries: string[];
  /** Used-market categories of the seller's live listings. */
  categoryIds: string[];
  verified: boolean;
  rating: number;
  muted: boolean;
}

/**
 * Which sellers hear about a «مطلوب» ad: same country, not the buyer, not
 * muted, with live listings in the ad's category (an ad without a category:
 * any live listing in the country). Ranked verified → rating, capped at `max`.
 */
export function matchWantedSellers(ad: WantedAdInput, candidates: SellerCandidate[], max: number): string[] {
  const scored: Array<{ id: string; score: number; rating: number }> = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c.userId) || c.userId === ad.buyerUserId || c.muted) continue;
    if (!c.countries.includes(ad.countryCode)) continue;
    const match = ad.categoryId ? c.categoryIds.includes(ad.categoryId) : c.categoryIds.length > 0;
    if (!match) continue;
    seen.add(c.userId);
    scored.push({ id: c.userId, score: c.verified ? 1 : 0, rating: c.rating });
  }
  scored.sort((a, b) => b.score - a.score || b.rating - a.rating);
  return scored.slice(0, Math.max(0, max)).map((s) => s.id);
}

/** Whether a seller's reply may point at a listing: theirs, live, visible, and in the ad's country. */
export function replyListingOk(
  l: { sellerUserId: string; status: ListingStatus; hiddenAt: Date | null; removedAt: Date | null; countryCode: string } | null,
  sellerUserId: string,
  countryCode: string,
): boolean {
  return !!l && l.sellerUserId === sellerUserId && PUBLIC_STATUSES.includes(l.status) && !l.hiddenAt && !l.removedAt && l.countryCode === countryCode;
}

// ── references ──────────────────────────────────────────────────────────────

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** "UL-7K3QZP" (listing) / "UW-…" (wanted). */
export function makeReference(prefix: 'UL' | 'UW', rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += REF_ALPHABET[Math.floor(rand() * REF_ALPHABET.length)];
  return `${prefix}-${s}`;
}
