/**
 * Managed vs open market for a country, from GET /public/site-config. Open while loading,
 * offline or when the endpoint does not exist yet. `useMarketCopy().t` picks the Montra-centric
 * wording (`<key>Managed`) in a managed market and the current wording otherwise.
 */
import { useCallback, useEffect, useState } from 'react';
import { marketModeFor, OPEN_SITE_CONFIG, siteConfig, type MarketMode, type SiteConfig } from '../api/siteConfig';
import { useSession } from '../auth/session';
import { useI18n } from '../i18n/I18nProvider';
import type { TranslateVars } from '../i18n/translate';

const TTL_MS = 5 * 60_000;
let cached: { at: number; value: SiteConfig } | null = null;
let inflight: Promise<SiteConfig> | null = null;

function load(): Promise<SiteConfig> {
  if (cached && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.value);
  inflight ??= siteConfig().then((value) => {
    cached = { at: Date.now(), value };
    inflight = null;
    return value;
  });
  return inflight;
}

/** Egypt is the only live market, so it is the answer for a guest with no country yet. */
const DEFAULT_COUNTRY = 'EG';

export function useMarketMode(countryCode?: string | null): { mode: MarketMode; managed: boolean } {
  const userCountry = useSession((s) => s.user?.countryCode ?? null);
  const [config, setConfig] = useState<SiteConfig>(cached?.value ?? OPEN_SITE_CONFIG);
  useEffect(() => {
    let alive = true;
    void load().then((value) => {
      if (alive) setConfig(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  const mode = marketModeFor(config, countryCode ?? userCountry ?? DEFAULT_COUNTRY);
  return { mode, managed: mode === 'MANAGED' };
}

export function useMarketCopy(countryCode?: string | null) {
  const { t } = useI18n();
  const { managed, mode } = useMarketMode(countryCode);
  const mt = useCallback(
    (key: string, vars?: TranslateVars): string => {
      if (managed) {
        const alt = t(`${key}Managed`, vars);
        if (alt !== `${key}Managed`) return alt;
      }
      return t(key, vars);
    },
    [managed, t],
  );
  return { t: mt, managed, mode };
}
