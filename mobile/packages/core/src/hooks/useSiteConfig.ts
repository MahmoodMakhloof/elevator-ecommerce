/** GET /public/site-config, asked once every five minutes for the whole app. The defaults answer while loading or offline. */
import { useEffect, useState } from 'react';
import { OPEN_SITE_CONFIG, siteConfig, type SiteConfig } from '../api/siteConfig';

const TTL_MS = 5 * 60_000;
let cached: { at: number; value: SiteConfig } | null = null;
let inflight: Promise<SiteConfig> | null = null;

function load(): Promise<SiteConfig> {
  if (cached && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.value);
  inflight ??= siteConfig().then((value) => {
    inflight = null;
    // Not reached: the last answer (or the defaults) for now, and the next screen asks again.
    if (value === OPEN_SITE_CONFIG) return cached?.value ?? value;
    cached = { at: Date.now(), value };
    return value;
  });
  return inflight;
}

export function useSiteConfig(): SiteConfig {
  const [value, setValue] = useState<SiteConfig>(cached?.value ?? OPEN_SITE_CONFIG);
  useEffect(() => {
    let alive = true;
    void load().then((next) => {
      if (alive) setValue(next);
    });
    return () => {
      alive = false;
    };
  }, []);
  return value;
}

/** Montra's WhatsApp number (E.164 digits) as the admin set it, or null: the entry is then hidden. */
export function useSupportWhatsapp(): string | null {
  return useSiteConfig().supportWhatsapp;
}
