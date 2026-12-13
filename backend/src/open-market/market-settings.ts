import { PrismaService } from '../prisma/prisma.service';
import { registerSettingsCacheReset, resetSettingsCaches } from '../settings/settings-cache-registry';
import { guardOwnedSettingsWrite, readOwnedSettingsVersion } from '../settings/settings-write-guard';
import { guardProfitSwitchWrites, logProfitSwitchChanges } from '../monetization/monetization-readiness';
import { cleanPrices } from '../providers/provider-policy';
import { MARKET_NUMERIC_KNOBS, MARKET_SETTING_KEYS, MAX_MANAGED_COMMISSION_PERCENT, MarketSettings, cleanHttpsUrl, parseCountryFlags, parseCountryModes, parseCountryPercents, parseCountryPhones, parseFeaturedPrices, parseMarketSettings } from './market-phase';

const CACHE_MS = 30_000;

/** A percent with at most 2 decimals inside 0..MAX_MANAGED_COMMISSION_PERCENT; anything else is refused by the DTO, and clamped here as a last line. */
function cleanPercent(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(Math.min(MAX_MANAGED_COMMISSION_PERCENT, n) * 100) / 100;
}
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
  if (patch.mode !== undefined)
    entries.push([MARKET_SETTING_KEYS.mode, JSON.stringify(parseCountryModes(patch.mode)), 'Market mode per country: OPEN | MANAGED (default OPEN)']);
  if (patch.paymentEnabled !== undefined) entries.push([MARKET_SETTING_KEYS.paymentEnabled, patch.paymentEnabled ? '1' : '0', 'Managed market: invoice + pay through Montra in the chat on/off']);
  if (patch.commissionPercent !== undefined)
    entries.push([MARKET_SETTING_KEYS.commissionPercent, String(cleanPercent(patch.commissionPercent)), 'Managed market: Montra commission percent added once on the customer price (0 = free)']);
  if (patch.closeCommissionPercent !== undefined)
    entries.push([MARKET_SETTING_KEYS.closeCommissionPercent, String(cleanPercent(patch.closeCommissionPercent)), 'Managed market: the commission percent the channel «close» button applies']);
  if (patch.chatEnabled !== undefined) entries.push([MARKET_SETTING_KEYS.chatEnabled, patch.chatEnabled ? '1' : '0', 'In-app chat of the managed market on/off']);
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
