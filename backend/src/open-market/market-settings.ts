import { PrismaService } from '../prisma/prisma.service';
import { cleanPrices } from '../providers/provider-policy';
import { MARKET_SETTING_KEYS, MarketSettings, parseMarketSettings } from './market-phase';

const CACHE_MS = 30_000;
let cache: { at: number; value: MarketSettings } | null = null;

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

export async function writeMarketSettings(prisma: PrismaService, patch: Partial<MarketSettings>, adminId: string): Promise<MarketSettings> {
  const entries: Array<[string, string, string]> = [];
  if (patch.phase !== undefined) entries.push([MARKET_SETTING_KEYS.phase, patch.phase, 'Open market phase: OPEN | QUOTA | SUBSCRIPTION']);
  if (patch.freeOffersPerMonth !== undefined)
    entries.push([MARKET_SETTING_KEYS.freeOffersPerMonth, String(patch.freeOffersPerMonth), 'Free new offers per trader per month (QUOTA/SUBSCRIPTION)']);
  if (patch.subscriptionPrices !== undefined)
    entries.push([MARKET_SETTING_KEYS.subscriptionPrices, JSON.stringify(cleanPrices(patch.subscriptionPrices)), 'Monthly trader market subscription price per country']);
  if (patch.rescueHours !== undefined) entries.push([MARKET_SETTING_KEYS.rescueHours, String(patch.rescueHours), 'Awake hours without offers before the rescue']);
  for (const [key, value, description] of entries) {
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value, label: description, category: 'market', updatedBy: adminId },
      update: { value, updatedBy: adminId },
    });
  }
  cache = null;
  return readMarketSettings(prisma, true);
}
