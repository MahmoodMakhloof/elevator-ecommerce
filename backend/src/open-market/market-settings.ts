import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { registerSettingsCacheReset, resetSettingsCaches } from '../settings/settings-cache-registry';
import { guardOwnedSettingsWrite, readOwnedSettingsVersion } from '../settings/settings-write-guard';
import { guardProfitSwitchWrites, logProfitSwitchChanges } from '../monetization/monetization-readiness';
import { cleanPrices } from '../providers/provider-policy';
import { MARKET_NUMERIC_KNOBS, MARKET_SETTING_KEYS, MarketSettings, cleanHttpsUrl, parseCountryFlags, parseCountryModes, parseCountryPercents, parseCountryPhones, parseFeaturedPrices, parseMarketSettings } from './market-phase';

const CACHE_MS = 30_000;
let cache: { at: number; value: MarketSettings } | null = null;

/** Drop the 30 s cache (after any settings write). */
export function resetMarketSettingsCache(): void {
  cache = null;
}
registerSettingsCacheReset(resetMarketSettingsCache);

/** What GET /admin/market/settings returns: the values plus `version` (send back as `expectedVersion`). */
export async function readMarketSettingsForAdmin(prisma: PrismaService): Promise<MarketSettings & { version: string | null }> {
  const value = await readMarketSettings(prisma, true);
  return { ...value, version: await readOwnedSettingsVersion(prisma, Object.values(MARKET_SETTING_KEYS)) };
}

/** The open-market profit switch and rescue settings (SystemSetting rows, category "market"). */
export async function readMarketSettings(prisma: PrismaService, fresh = false): Promise<MarketSettings> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: Object.values(MARKET_SETTING_KEYS) } },
    select: { key: true, value: true },
  });
  const value = parseMarketSettings(Object.fromEntries(rows.map((r) => [r.key, r.value ?? undefined])));
  cache = { at: Date.now(), value };
  return value;
}

/** 400 MANAGED_NEEDS_MARGIN when a country in MANAGED mode has no Montra margin. */
export function assertManagedHasMargin(mode: Record<string, string>, margins: Record<string, number>): void {
  const missing = Object.entries(mode)
    .filter(([code, m]) => m === 'MANAGED' && typeof margins[code] !== 'number')
    .map(([code]) => code);
  if (missing.length) {
    throw new BadRequestException({
      statusCode: 400,
      code: 'MANAGED_NEEDS_MARGIN',
      message: `Set the Montra margin (market.concierge.marginPercent) for ${missing.join(', ')} before managing its market`,
      countries: missing,
    });
  }
}

/**
 * 400 MANAGED_CURRENCY_UNSUPPORTED: the trader dues ledger that settles managed orders is EGP only
 * (docs/MONEY.md), so only a country whose currency is EGP can be managed for now.
 */
export async function assertManagedCurrency(prisma: PrismaService, mode: Record<string, string>): Promise<void> {
  const codes = Object.entries(mode).filter(([, m]) => m === 'MANAGED').map(([c]) => c);
  if (!codes.length) return;
  const rows = await prisma.country.findMany({ where: { code: { in: codes } }, select: { code: true, currency: true } });
  const bad = codes.filter((c) => rows.find((r) => r.code === c)?.currency !== 'EGP');
  if (bad.length) {
    throw new BadRequestException({ statusCode: 400, code: 'MANAGED_CURRENCY_UNSUPPORTED', message: `Managed market needs an EGP country for now (${bad.join(', ')})`, countries: bad });
  }
}

export async function writeMarketSettings(
  prisma: PrismaService,
  patch: Partial<Omit<MarketSettings, 'featuredPrices' | 'conciergeEnabled' | 'conciergeMarginPercent' | 'mode'>> & {
    featuredPrices?: unknown;
    conciergeEnabled?: unknown;
    conciergeMarginPercent?: unknown;
    conciergeContactPhone?: unknown;
    mode?: unknown;
    expectedVersion?: string;
    confirmOpen?: string[];
  },
  adminId: string,
): Promise<MarketSettings & { version: string | null }> {
  const entries: Array<[string, string, string]> = [];
  if (patch.phase !== undefined) entries.push([MARKET_SETTING_KEYS.phase, patch.phase, 'Open market phase: OPEN | QUOTA | SUBSCRIPTION']);
  if (patch.freeOffersPerMonth !== undefined)
    entries.push([MARKET_SETTING_KEYS.freeOffersPerMonth, String(patch.freeOffersPerMonth), 'Free new offers per trader per month (QUOTA/SUBSCRIPTION)']);
  if (patch.subscriptionPrices !== undefined)
    entries.push([MARKET_SETTING_KEYS.subscriptionPrices, JSON.stringify(cleanPrices(patch.subscriptionPrices)), 'Monthly trader market subscription price per country']);
  if (patch.rescueHours !== undefined) entries.push([MARKET_SETTING_KEYS.rescueHours, String(patch.rescueHours), 'Awake hours without offers before the rescue']);
  for (const [k] of MARKET_NUMERIC_KNOBS) {
    if (patch[k] !== undefined) entries.push([MARKET_SETTING_KEYS[k], String(patch[k]), `Open market timing: ${k}`]);
  }
  if (patch.widenEnabled !== undefined) entries.push([MARKET_SETTING_KEYS.widenEnabled, patch.widenEnabled ? '1' : '0', 'Auto-widen requests without enough offers']);
  if (patch.priorityEnabled !== undefined) entries.push([MARKET_SETTING_KEYS.priorityEnabled, patch.priorityEnabled ? '1' : '0', 'Founding traders hear about new requests first']);
  if (patch.featuredEnabled !== undefined) entries.push([MARKET_SETTING_KEYS.featuredEnabled, patch.featuredEnabled ? '1' : '0', 'Featured trader placement (purchase, badge, ranking)']);
  if (patch.featuredPrices !== undefined)
    entries.push([MARKET_SETTING_KEYS.featuredPrices, JSON.stringify(parseFeaturedPrices(patch.featuredPrices)), 'Monthly featured placement price per country / category']);
  if (patch.traderLinkAppUrl !== undefined)
    entries.push([MARKET_SETTING_KEYS.traderLinkAppUrl, cleanHttpsUrl(patch.traderLinkAppUrl), 'App download link at the end of the trader reply-link page']);
  if (patch.conciergeEnabled !== undefined)
    entries.push([MARKET_SETTING_KEYS.conciergeEnabled, JSON.stringify(parseCountryFlags(patch.conciergeEnabled)), 'Manual concierge on/off per country']);
  if (patch.conciergeMarginPercent !== undefined)
    entries.push([MARKET_SETTING_KEYS.conciergeMarginPercent, JSON.stringify(parseCountryPercents(patch.conciergeMarginPercent)), 'Default Montra margin (percent) per country']);
  if (patch.conciergeContactPhone !== undefined)
    entries.push([MARKET_SETTING_KEYS.conciergeContactPhone, JSON.stringify(parseCountryPhones(patch.conciergeContactPhone)), 'Montra contact number per country (Montra-branded offers)']);
  if (patch.mode !== undefined) {
    const mode = parseCountryModes(patch.mode);
    // MANAGED sells at cost + margin: refuse a state where a country is managed with no margin to add
    // (the customer would be quoted nothing). Checked against the state AFTER this write.
    const current = await readMarketSettings(prisma, true);
    const margins = patch.conciergeMarginPercent !== undefined ? parseCountryPercents(patch.conciergeMarginPercent) : current.conciergeMarginPercent;
    assertManagedHasMargin(mode, margins);
    await assertManagedCurrency(prisma, mode);
    entries.push([MARKET_SETTING_KEYS.mode, JSON.stringify(mode), 'Market mode per country: OPEN | MANAGED (default OPEN)']);
  } else if (patch.conciergeMarginPercent !== undefined) {
    const current = await readMarketSettings(prisma, true);
    assertManagedHasMargin(current.mode, parseCountryPercents(patch.conciergeMarginPercent));
  }
  await guardOwnedSettingsWrite(
    prisma,
    entries.map(([key, value]) => ({ key, value })),
    patch.expectedVersion,
    'PATCH /admin/market/settings',
  );
  const switchChanges = await guardProfitSwitchWrites(prisma, entries.map(([key, value]) => ({ key, value })), { confirmations: patch.confirmOpen });
  for (const [key, value, description] of entries) {
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value, label: description, category: 'market', updatedBy: adminId },
      update: { value, updatedBy: adminId },
    });
  }
  cache = null;
  resetSettingsCaches();
  await logProfitSwitchChanges(prisma, switchChanges, adminId);
  return readMarketSettingsForAdmin(prisma);
}
