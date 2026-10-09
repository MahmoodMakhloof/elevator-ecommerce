/**
 * The admin "banners" feature feeds the home hero: the first active banner
 * (by `order`) supplies the hero's background image and replaces its built-in
 * eyebrow, headline and description. There is no slider — one banner, shown
 * calmly — so a second active banner is simply not shown.
 *
 * Pure helpers (no React, no API client) so the selection and the language
 * fallback can be unit-tested.
 */
export interface HeroBanner {
  id: string;
  title: string;
  titleAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  eyebrow?: string | null;
  eyebrowAr?: string | null;
  image?: string | null;
  link?: string | null;
  isActive?: boolean;
  order?: number;
}

const text = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

/**
 * Chooses the banner the hero shows from the `/banners?activeOnly=true`
 * response (a bare array or `{ data: [...] }`), or null when there is none.
 * Inactive banners and banners with no title in either language are skipped.
 */
export function pickHeroBanner(response: unknown): HeroBanner | null {
  const list = Array.isArray(response)
    ? response
    : response && typeof response === "object" && Array.isArray((response as { data?: unknown }).data)
      ? ((response as { data: unknown[] }).data)
      : [];

  const safeLink = (link: unknown): string | null => {
    const value = text(link);
    if (!value) return null;
    // Admin-entered; only an internal path or an https URL may become a link.
    return value.startsWith("/") || /^https:\/\//i.test(value) ? value : null;
  };

  const candidates = list
    .filter((b): b is HeroBanner => !!b && typeof b === "object" && typeof (b as HeroBanner).id === "string")
    .filter((b) => b.isActive !== false)
    .filter((b) => text(b.title) || text(b.titleAr))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const first = candidates[0];
  return first ? { ...first, link: safeLink(first.link) } : null;
}

export interface HeroBannerCopy {
  eyebrow?: string;
  title: string;
  description?: string;
}

/**
 * The banner's copy in the reader's language, falling back to the other
 * language for any field left empty, so a banner filled in only in Arabic
 * still reads as a complete hero for an English visitor.
 */
export function heroBannerCopy(banner: HeroBanner, locale: string): HeroBannerCopy {
  const pick = (en?: string | null, ar?: string | null) =>
    locale === "ar" ? text(ar) ?? text(en) : text(en) ?? text(ar);
  return {
    eyebrow: pick(banner.eyebrow, banner.eyebrowAr),
    title: pick(banner.title, banner.titleAr) ?? "",
    description: pick(banner.description, banner.descriptionAr),
  };
}
