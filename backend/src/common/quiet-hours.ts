/**
 * The one quiet-hours rule for every scheduled customer/trader/provider
 * message (market, services, tenders, cabins, WhatsApp). The window is two
 * admin settings (`notifications.quietStartHour` / `quietEndHour`, registry
 * default 22 → 8) evaluated in the recipient country's time zone.
 */
import { registerSettingsCacheReset } from '../settings/settings-cache-registry';
import { registryNumberDefault, readRegistryNumbers, type SystemSettingReader } from '../settings/settings-reader';

export const QUIET_START_KEY = 'notifications.quietStartHour';
export const QUIET_END_KEY = 'notifications.quietEndHour';

export interface QuietWindow {
  /** First quiet hour (0–23). */
  start: number;
  /** First awake hour again (0–23). start === end means no quiet hours. */
  end: number;
}

/** The registry defaults, for pure code and specs that need a window without a DB. */
export function defaultQuietWindow(): QuietWindow {
  return { start: registryNumberDefault(QUIET_START_KEY), end: registryNumberDefault(QUIET_END_KEY) };
}

/** The hour (0–23) it is now in a time zone; UTC if the zone is unknown. */
export function localHour(timezone: string | null | undefined, now: Date): number {
  try {
    const h = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: timezone || 'UTC' }).format(now);
    return Number(h) % 24;
  } catch {
    return now.getUTCHours();
  }
}

/** Is `hour` inside [start, end)? Handles windows that wrap midnight; start === end is empty. */
export function hourInQuietWindow(hour: number, w: QuietWindow): boolean {
  if (w.start === w.end) return false;
  return w.start < w.end ? hour >= w.start && hour < w.end : hour >= w.start || hour < w.end;
}

/** Pure check against an explicit window, in the zone's local time. */
export function isQuietHours(timezone: string | null | undefined, now: Date, window: QuietWindow): boolean {
  return hourInQuietWindow(localHour(timezone, now), window);
}

// One settings read per 30 s (same cache window as market-settings), not one per message.
const CACHE_MS = 30_000;
let cache: { at: number; value: QuietWindow } | null = null;

/** The configured window (cached 30 s; a failed read yields the registry default). */
export async function getQuietWindow(prisma: SystemSettingReader): Promise<QuietWindow> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const v = await readRegistryNumbers(prisma, [QUIET_START_KEY, QUIET_END_KEY]);
  const value = { start: v[QUIET_START_KEY], end: v[QUIET_END_KEY] };
  cache = { at: Date.now(), value };
  return value;
}

/** Drop the cached window (tests, or right after the admin saves it). */
export function resetQuietWindowCache(): void {
  cache = null;
}
registerSettingsCacheReset(resetQuietWindowCache);

/** Is it quiet now in `timezone`, per the configured window? */
export async function isQuietNow(prisma: SystemSettingReader, timezone: string | null | undefined, now: Date): Promise<boolean> {
  return isQuietHours(timezone, now, await getQuietWindow(prisma));
}
