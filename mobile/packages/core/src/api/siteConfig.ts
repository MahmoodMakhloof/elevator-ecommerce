/**
 * Public site settings (GET /public/site-config, no auth). Today only the market switch is
 * read: `market.mode` is a JSON string like `{"EG":"MANAGED"}` (country -> MANAGED | OPEN).
 * A missing/unreachable endpoint, a missing field or bad JSON all mean OPEN.
 */
import { http } from './http';

export type MarketMode = 'MANAGED' | 'OPEN';

export interface SiteConfig {
  /** country code (upper case) -> mode */
  marketModes: Record<string, MarketMode>;
}

export const OPEN_SITE_CONFIG: SiteConfig = { marketModes: {} };

export function parseSiteConfig(raw: unknown): SiteConfig {
  const market = raw && typeof raw === 'object' ? (raw as { market?: unknown }).market : null;
  let mode: unknown = market && typeof market === 'object' ? (market as { mode?: unknown }).mode : null;
  if (typeof mode === 'string') {
    try {
      mode = JSON.parse(mode);
    } catch {
      mode = null;
    }
  }
  const marketModes: Record<string, MarketMode> = {};
  if (mode && typeof mode === 'object') {
    for (const [k, v] of Object.entries(mode as Record<string, unknown>)) {
      if (typeof v === 'string' && v.toUpperCase() === 'MANAGED') marketModes[k.toUpperCase()] = 'MANAGED';
    }
  }
  return { marketModes };
}

export function marketModeFor(config: SiteConfig | null | undefined, countryCode: string | null | undefined): MarketMode {
  if (!config || !countryCode) return 'OPEN';
  return config.marketModes[countryCode.toUpperCase()] ?? 'OPEN';
}

export async function siteConfig(signal?: AbortSignal): Promise<SiteConfig> {
  try {
    return parseSiteConfig(await http.get<unknown>('/public/site-config', undefined, { signal, auth: false }));
  } catch {
    return OPEN_SITE_CONFIG;
  }
}
