import { randomInt } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { localizedName, t } from '../i18n/i18n';
import { maskContacts, maskText } from '../open-market/contact-mask';
import { trustView } from './trust-badges';
import { registerSettingsCacheReset, resetSettingsCaches } from '../settings/settings-cache-registry';
import { guardOwnedSettingsWrite, readOwnedSettingsVersion } from '../settings/settings-write-guard';
import { guardProfitSwitchWrites, logProfitSwitchChanges } from '../monetization/monetization-readiness';
import { INSTANT_SETTING_KEYS, InstantSettings, cleanDuesLimits } from '../service-jobs/instant/instant-policy';
import {
  DEFAULT_PROVIDER_SETTINGS,
  PROVIDER_SETTING_KEYS,
  ProviderSettings,
  cleanPrices,
  parseProviderSettings,
} from './provider-policy';

export const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** SJ-XXXXXX (jobs) / SUB-XXXXXX (subscriptions) / SC-XXXXXX (maintenance contracts). */
export function newReference(prefix: 'SJ' | 'SUB' | 'SC'): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${prefix}-${s}`;
}

// ── settings (system_settings rows, category "providers") ───────────────────

const SETTINGS_CACHE_MS = 30_000;
let settingsCache: { at: number; value: ProviderSettings } | null = null;

/** Drop the 30 s cache (after any settings write). */
export function resetProviderSettingsCache(): void {
  settingsCache = null;
}
registerSettingsCacheReset(resetProviderSettingsCache);

/** What GET /admin/services/settings returns: the values plus `version` (send back as `expectedVersion`). */
export async function readProviderSettingsForAdmin(prisma: PrismaService): Promise<ProviderSettings & { version: string | null }> {
  const value = await readProviderSettings(prisma, true);
  return { ...value, version: await readOwnedSettingsVersion(prisma, Object.values(PROVIDER_SETTING_KEYS)) };
}

export async function readProviderSettings(prisma: PrismaService, fresh = false): Promise<ProviderSettings> {
  if (!fresh && settingsCache && Date.now() - settingsCache.at < SETTINGS_CACHE_MS) return settingsCache.value;
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: Object.values(PROVIDER_SETTING_KEYS) } },
    select: { key: true, value: true },
  });
  const value = parseProviderSettings(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  settingsCache = { at: Date.now(), value };
  return value;
}

export async function writeProviderSettings(
  prisma: PrismaService,
  patch: Omit<Partial<ProviderSettings>, 'instant'> & { instant?: Partial<InstantSettings>; expectedVersion?: string; confirmOpen?: string[] },
  adminId: string,
): Promise<ProviderSettings & { version: string | null }> {
  const entries: Array<[string, string, string]> = [];
  if (patch.phase !== undefined) entries.push([PROVIDER_SETTING_KEYS.phase, patch.phase, 'Services phase: OPEN | SUBSCRIPTION']);
  if (patch.freeJobsPerMonth !== undefined)
    entries.push([PROVIDER_SETTING_KEYS.freeJobsPerMonth, String(patch.freeJobsPerMonth), 'Free job answers per month without a subscription']);
  if (patch.subscriptionPrices !== undefined)
    entries.push([PROVIDER_SETTING_KEYS.subscriptionPrices, JSON.stringify(cleanPrices(patch.subscriptionPrices)), 'Monthly provider subscription price per country']);
  if (patch.jobTtlDays !== undefined) entries.push([PROVIDER_SETTING_KEYS.jobTtlDays, String(patch.jobTtlDays), 'Days a job stays open for offers']);
  if (patch.contractBilling !== undefined)
    entries.push([PROVIDER_SETTING_KEYS.contractBilling, patch.contractBilling ? '1' : '0', 'Maintenance contracts billed in-app (profit switch, default off)']);
  if (patch.contractCommissionPercent !== undefined)
    entries.push([PROVIDER_SETTING_KEYS.contractCommissionPercent, String(patch.contractCommissionPercent), 'Montra commission on in-app contract billing (%)']);
  if (patch.instant) {
    const I = INSTANT_SETTING_KEYS;
    const i = patch.instant;
    const flag = (b: boolean) => (b ? '1' : '0');
    if (i.dispatchMode !== undefined) entries.push([I.dispatchMode, i.dispatchMode, 'Technician dispatch: OFFERS | INSTANT']);
    if (i.acceptWindowSeconds !== undefined) entries.push([I.acceptWindowSeconds, String(i.acceptWindowSeconds), 'Seconds a technician has to accept an instant job']);
    if (i.waveSize !== undefined) entries.push([I.waveSize, String(i.waveSize), 'Technicians offered an instant job per wave']);
    if (i.maxWaves !== undefined) entries.push([I.maxWaves, String(i.maxWaves), 'Waves before an instant job falls back to offers']);
    if (i.fallbackToOffers !== undefined) entries.push([I.fallbackToOffers, flag(i.fallbackToOffers), 'Fall back to the offers system when nobody accepts']);
    if (i.radiusKm !== undefined) entries.push([I.radiusKm, String(i.radiusKm), 'Instant search radius in km (0 = region only)']);
    if (i.maxActivePerProvider !== undefined) entries.push([I.maxActivePerProvider, String(i.maxActivePerProvider), 'Active instant jobs per technician']);
    if (i.shareContactsAfterAccept !== undefined) entries.push([I.shareContactsAfterAccept, flag(i.shareContactsAfterAccept), 'Show customer and technician phones after accept']);
    if (i.visitFeePolicy !== undefined) entries.push([I.visitFeePolicy, i.visitFeePolicy, 'Who pays the visit fee: CUSTOMER | WAIVED_IF_REPAIRED']);
    if (i.autoConfirmPaymentHours !== undefined) entries.push([I.autoConfirmPaymentHours, String(i.autoConfirmPaymentHours), 'Hours before a direct payment is auto-confirmed']);
    if (i.noShowMinutes !== undefined) entries.push([I.noShowMinutes, String(i.noShowMinutes), 'Minutes before a no-show technician can be replaced']);
    if (i.jobCommissionEnabled !== undefined) entries.push([I.jobCommissionEnabled, flag(i.jobCommissionEnabled), 'Montra commission on instant jobs (profit switch, default off)']);
    if (i.jobCommissionPercent !== undefined) entries.push([I.jobCommissionPercent, String(Math.round(i.jobCommissionPercent * 100) / 100), 'Montra commission on instant jobs (%)']);
    if (i.jobCommissionBase !== undefined) entries.push([I.jobCommissionBase, i.jobCommissionBase, 'Commission base: LABOUR_AND_VISIT | TOTAL']);
    if (i.disputeWindowHours !== undefined) entries.push([I.disputeWindowHours, String(i.disputeWindowHours), 'Hours either side may dispute a paid instant job before settlement']);
    if (i.providerDuesLimit !== undefined) entries.push([I.providerDuesLimit, JSON.stringify(cleanDuesLimits(i.providerDuesLimit)), 'Open commission dues per country above which a technician is not offered instant jobs']);
    if (i.jobPayment !== undefined) entries.push([I.jobPayment, i.jobPayment, 'Instant job payment: DIRECT_CASH | THROUGH_MONTRA (profit switch, default DIRECT_CASH)']);
  }
  await guardOwnedSettingsWrite(
    prisma,
    entries.map(([key, value]) => ({ key, value })),
    patch.expectedVersion,
    'PUT /admin/services/settings',
  );
  const switchChanges = await guardProfitSwitchWrites(prisma, entries.map(([key, value]) => ({ key, value })), { confirmations: patch.confirmOpen });
  for (const [key, value, label] of entries) {
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value, category: 'providers', label, updatedBy: adminId },
      update: { value, updatedBy: adminId },
    });
  }
  settingsCache = null;
  resetSettingsCaches();
  await logProfitSwitchChanges(prisma, switchChanges, adminId);
  return readProviderSettingsForAdmin(prisma);
}

export { DEFAULT_PROVIDER_SETTINGS };

// ── selects and views ───────────────────────────────────────────────────────

export const PLACE_SELECT = {
  countryCode: true,
  city: true,
  region: { select: { id: true, nameAr: true, nameEn: true } },
  country: { select: { code: true, nameAr: true, nameEn: true, currency: true, currencyDecimals: true } },
} satisfies Prisma.ServiceJobSelect;

/** What anybody may see of a provider (never a phone). */
export const PROVIDER_PUBLIC_SELECT = {
  id: true,
  kind: true,
  displayName: true,
  logo: true,
  bio: true,
  countryCode: true,
  coversWholeCountry: true,
  yearsExperience: true,
  portfolio: true,
  otherServices: true,
  rating: true,
  ratingCount: true,
  responseRate: true,
  responseMinutes: true,
  acceptingJobs: true,
  tier: true,
  subscribedUntil: true,
  createdAt: true,
  // Trust badges (providers/trust-badges.ts).
  jobsReceived: true,
  confirmedDeals: true,
  dealRatingShare: true,
  activeContracts: true,
  country: { select: { code: true, nameAr: true, nameEn: true } },
  services: { select: { category: { select: { id: true, slug: true, nameAr: true, nameEn: true, translations: true, icon: true, group: true } } } },
  regions: { select: { region: { select: { id: true, nameAr: true, nameEn: true } } } },
  brands: { select: { brand: true } },
} satisfies Prisma.ServiceProviderProfileSelect;

export type ProviderPublicRow = Prisma.ServiceProviderProfileGetPayload<{ select: typeof PROVIDER_PUBLIC_SELECT }>;

/** Flattens the relations and masks contact details typed into the bio. */
export function providerPublicView(p: ProviderPublicRow, locale: string, now = new Date()) {
  const { services, regions, brands, tier, subscribedUntil, jobsReceived, confirmedDeals, dealRatingShare, activeContracts, ...rest } = p;
  const subscriber = tier === 'EXEMPT' || (!!subscribedUntil && subscribedUntil > now);
  return {
    ...rest,
    /** Trust badges: confirmed jobs, member since, response time, «صفقة مؤكدة» share, active contracts. */
    trust: trustView(
      { createdAt: p.createdAt, confirmedDeals, responseMinutes: p.responseMinutes, jobsReceived, dealRatingShare, ratingCount: p.ratingCount, activeContracts },
      now,
    ),
    bio: maskText(p.bio, t(locale, 'market.contactHidden')),
    /** With the «other» category: which other services (free text, contact-masked). */
    otherServices: maskText(p.otherServices, t(locale, 'market.contactHidden')),
    /** The categories offered (admin-managed; `group` for grouping). */
    categories: services.map((s) => s.category),
    regions: regions.map((r) => r.region),
    brands: brands.map((b) => b.brand),
    portfolio: Array.isArray(p.portfolio) ? (p.portfolio as string[]) : [],
    verified: true,
    featured: subscriber,
  };
}

/** What a provider sees of the customer: never name or phone. */
export const REQUESTER_SELECT = {
  select: { proType: true, proCompanyName: true, _count: { select: { serviceJobs: true } } },
} satisfies Prisma.UserDefaultArgs;

export function requesterView(u: { proType: 'TECHNICIAN' | 'COMPANY' | null; proCompanyName: string | null; _count: { serviceJobs: number } }) {
  return { proType: u.proType, companyName: u.proType === 'COMPANY' ? u.proCompanyName : null, jobsCount: u._count.serviceJobs };
}

type Place = { city: string | null; region: { nameAr: string; nameEn: string } | null; country: { nameAr: string; nameEn: string } };

export function placeText(p: Place, locale: string): string {
  const parts = [p.city, p.region ? localizedName(p.region, locale) : null, localizedName(p.country, locale)].filter(Boolean);
  return [...new Set(parts)].join(locale === 'ar' ? '، ' : ', ');
}

/** Offer text the customer sees before "contact": phones/links/e-mails masked. */
export function maskOfferText<T extends { note: string | null; availability: string | null }>(o: T, placeholder: string) {
  const note = o.note ? maskContacts(o.note, placeholder) : null;
  const availability = o.availability ? maskContacts(o.availability, placeholder) : null;
  return {
    ...o,
    note: note?.text ?? null,
    availability: availability?.text ?? null,
    contactMasked: !!note?.masked || !!availability?.masked,
  };
}

/** Rounds to the currency's minor units; null/undefined stay null. */
export function roundMoney(v: number | null | undefined, decimals: number): number | null {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  const f = 10 ** Math.max(0, Math.min(3, decimals));
  return Math.round(v * f) / f;
}

/** Category name in a language, for notifications. */
export function categoryLabel(locale: string, c: { nameAr: string; nameEn: string; translations?: unknown } | null | undefined): string {
  if (!c) return '';
  const tr = c.translations && typeof c.translations === 'object' ? (c.translations as Record<string, unknown>)[locale] : null;
  if (typeof tr === 'string' && tr) return tr;
  return localizedName(c, locale);
}

/** What a job carries about its category. */
export const JOB_CATEGORY_SELECT = { select: { id: true, slug: true, nameAr: true, nameEn: true, icon: true, group: true } } as const;
