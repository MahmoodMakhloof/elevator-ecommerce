/**
 * Public site settings (GET /public/site-config, no auth): the market switch, `market.mode`, a JSON
 * string like `{"EG":"MANAGED"}` (country -> MANAGED | OPEN), and Montra's own WhatsApp number,
 * `contact.whatsapp`, as the admin set it for the website. A missing/unreachable endpoint, a
 * missing field or bad JSON all mean OPEN and no number.
 */
import { config, normalizePhoneDigits } from '../config';
import { http } from './http';

export type MarketMode = 'MANAGED' | 'OPEN';

export interface SiteConfig {
  /** country code (upper case) -> mode */
  marketModes: Record<string, MarketMode>;
  /** E.164 digits without "+"; null hides every «واتساب» entry. */
  supportWhatsapp: string | null;
}

export const OPEN_SITE_CONFIG: SiteConfig = { marketModes: {}, supportWhatsapp: config.supportWhatsapp };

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
  const contact = raw && typeof raw === 'object' ? (raw as { contact?: { whatsapp?: unknown } | null }).contact : null;
  const whatsapp = typeof contact?.whatsapp === 'string' ? normalizePhoneDigits(contact.whatsapp) : null;
  return { marketModes, supportWhatsapp: whatsapp ?? config.supportWhatsapp };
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
