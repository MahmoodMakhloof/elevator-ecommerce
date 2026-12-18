import { fetchFromApi } from "@/lib/api/server";
import { OPEN_PILOT, parsePilot, type PilotScope } from "@/lib/pilot";

/**
 * Contact, social and company details the admin controls from the dashboard's
 * settings screen. Fetched once per render pass in the root layout and passed
 * down, so the footer, the WhatsApp button and the structured data all agree.
 */
export interface SiteConfig {
  contact: {
    phonePrimary?: string;
    phoneSecondary?: string;
    whatsapp?: string;
    email?: string;
    supportEmail?: string;
    address?: string;
    addressEn?: string;
    businessHours?: string;
    mapsUrl?: string;
    latitude?: string;
    longitude?: string;
  };
  social: {
    facebook?: string;
    tiktok?: string;
    instagram?: string;
    youtube?: string;
    linkedin?: string;
    x?: string;
  };
  company: {
    name?: string;
    tagline?: string;
    logo?: string;
    website?: string;
  };
  site: {
    title?: string;
    description?: string;
  };
  services: {
    feeNewInstallation?: string;
    feeRepair?: string;
    feeMaintenanceContract?: string;
    feeModernization?: string;
    depositPercent?: string;
    emergencyPhone?: string;
    /**
     * Lowest resolved inspection fee per service type, across its enabled
     * governorates ("starting from X" on marketing pages) — null when a type
     * has no coverage yet. Sourced from `GET /public/services/config`'s
     * `minFees` (see `getSiteConfig`), a different endpoint than the rest of
     * this group; a hiccup fetching it degrades to "price depends on the
     * governorate" rather than losing the contact details below.
     */
    minFees?: Record<string, number | null>;
  };
  /** Market mode per country as the admin stored it, e.g. {"EG":"MANAGED"} (a country not listed is open). */
  market?: { mode?: string };
  /** Pilot scope (GET /public/pilot): hidden sections. Absent = everything open. */
  pilot?: PilotScope;
}

/**
 * What the site shows when the API is unreachable. A footer with no phone
 * number is worse than a slightly stale one, so these mirror the values the
 * seed installs rather than rendering an empty block.
 */
const FALLBACK: SiteConfig = {
  contact: {
    phonePrimary: "+201016180477",
    whatsapp: "201016180477",
    email: "info@montralift.com",
    address: "القاهرة، مصر",
    addressEn: "Cairo, Egypt",
  },
  social: {},
  company: {
    name: "Montra",
    website: "montralift.com",
  },
  site: {},
  services: {},
};

export async function getSiteConfig(): Promise<SiteConfig> {
  try {
    const raw = await fetchFromApi<Partial<SiteConfig>>("/public/site-config", undefined, {
      // Contact details change rarely; 5 minutes keeps every page statically
      // renderable while still picking an edit up without a redeploy.
      revalidate: 300,
    });

    // Separate endpoint (the services module's own public config), so its
    // failure degrades gracefully instead of taking down the whole call —
    // see the `minFees` doc comment above.
    const minFees = await fetchFromApi<{ minFees?: Record<string, number | null> }>(
      "/public/services/config",
      undefined,
      { revalidate: 300 },
    )
      .then((c) => c?.minFees ?? {})
      .catch(() => ({}));

    // Pilot scope: its own endpoint, and a failure means «everything open».
    const pilot = await fetchFromApi<unknown>("/public/pilot", undefined, { revalidate: 300 })
      .then(parsePilot)
      .catch(() => OPEN_PILOT);

    return {
      pilot,
      contact: { ...FALLBACK.contact, ...(raw?.contact ?? {}) },
      social: { ...(raw?.social ?? {}) },
      company: { ...FALLBACK.company, ...(raw?.company ?? {}) },
      site: { ...(raw?.site ?? {}) },
      services: { ...(raw?.services ?? {}), minFees },
      market: { mode: raw?.market?.mode },
    };
  } catch {
    return FALLBACK;
  }
}

/** Digits only — wa.me rejects spaces, dashes and a leading +. */
export function whatsappHref(number: string | undefined, message?: string): string | null {
  const digits = (number ?? "").replace(/\D/g, "");
  if (!digits) return null;
  const query = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${query}`;
}

/** Admins paste bare domains as often as full URLs; make either one clickable. */
export function externalHref(url: string | undefined): string | null {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
