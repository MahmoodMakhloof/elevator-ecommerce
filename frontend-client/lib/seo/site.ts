/**
 * Single source of truth for SEO/site identity. Env-overridable so the public
 * domain is configurable instead of hardcoded across the app.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://montralift.com"
).replace(/\/$/, "");

export const SITE_NAME_AR = "مونترا ماركت بليس";
export const SITE_NAME_EN = "Montra Marketplace";
export const ORG_NAME_AR = "مونترا";
export const ORG_NAME_EN = "Montra";

/** Standalone logo asset (SVG) used for Organization structured data. */
export const LOGO_URL = `${SITE_URL}/montra-logo.svg`;

/** Absolute URL helper — turns an app path into a canonical absolute URL. */
export function absoluteUrl(path = ""): string {
  if (!path) return SITE_URL;
  if (/^https?:\/\//.test(path)) return path;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Clamp a description to a search-friendly length without cutting mid-word. */
export function clampDescription(input: string | undefined | null, max = 155): string {
  const text = (input ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 40 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}
