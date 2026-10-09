/**
 * Logos shipped with the storefront under public/media/brands/{slug}.webp,
 * for manufacturer brands whose row has no logo of its own. Trimmed from the
 * verified logos in catalog-data/media/brands. To add one, drop the file in
 * and list its slug here.
 */
const BUNDLED = new Set([
  "artronic",
  "door-life",
  "has",
  "kas",
  "marazzi",
  "montanari",
  "monteferro",
  "otak",
  "sicor",
  "sigma",
  "star-tek",
]);

/**
 * The bundled logo for a brand slug, or null. Callers try the brand's own
 * logo first (`absoluteUploadUrl(brand.logo, apiBase) ?? bundledBrandLogo(...)`),
 * so a logo set in the admin always wins.
 */
export function bundledBrandLogo(slug: string): string | null {
  return BUNDLED.has(slug) ? `/media/brands/${slug}.webp` : null;
}
