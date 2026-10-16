/**
 * Catalog display helpers shared by the listings and item-request pages.
 * Pure module (no React, no axios) so it is unit-testable with tsx.
 */

type AppLocale = "ar" | "en";

/** Anything with an English name and an optional Arabic one (items, categories, brands). */
export interface Named {
  name?: string | null;
  nameAr?: string | null;
}

/**
 * Name in the active locale, falling back to the other language so a row is
 * never blank: Arabic UI prefers `nameAr`, English UI prefers `name`.
 */
export function localizedName(entity: Named | null | undefined, locale: AppLocale): string {
  if (!entity) return "";
  const ar = entity.nameAr?.trim() || "";
  const en = entity.name?.trim() || "";
  return locale === "ar" ? ar || en : en || ar;
}

/** The name in the other language, only when it differs from the primary one. */
export function secondaryName(entity: Named | null | undefined, locale: AppLocale): string {
  if (!entity) return "";
  const primary = localizedName(entity, locale);
  const other = (locale === "ar" ? entity.name : entity.nameAr)?.trim() || "";
  return other && other !== primary ? other : "";
}

/** Anything with an English description and an optional Arabic one (catalog items). */
export interface Described {
  description?: string | null;
  descriptionAr?: string | null;
}

/**
 * The item's description in the active locale (Arabic UI prefers
 * `descriptionAr`), falling back to the other language; "" when it has none.
 */
export function localizedDescription(entity: Described | null | undefined, locale: AppLocale): string {
  if (!entity) return "";
  const ar = entity.descriptionAr?.trim() || "";
  const en = entity.description?.trim() || "";
  return locale === "ar" ? ar || en : en || ar;
}

/** The description in the other language, only when it differs from the primary one. */
export function secondaryDescription(entity: Described | null | undefined, locale: AppLocale): string {
  if (!entity) return "";
  const primary = localizedDescription(entity, locale);
  const other = (locale === "ar" ? entity.description : entity.descriptionAr)?.trim() || "";
  return other && other !== primary ? other : "";
}

/** A category node as the categories endpoint returns it (mains carry `children`). */
export interface CategoryNode extends Named {
  id: string;
  name: string;
  children?: CategoryNode[] | null;
}

/**
 * Depth-first walk collecting ONLY the selectable leaves, each tagged with its
 * top-level group for context.
 *
 * A category is selectable when it has a parent AND no children: the backend
 * rejects anything else (`assertIsSubCategory`), so offering a main category
 * just sets the supplier up for a request the platform cannot approve. A main
 * with no children at all is dropped entirely rather than shown as a dead end.
 */
export function collectLeafCategories(
  categories: CategoryNode[],
  locale: AppLocale,
  group = "",
): Array<{ category: CategoryNode; group: string }> {
  return categories.flatMap((category) => {
    if ((category.children?.length ?? 0) === 0) return group ? [{ category, group }] : [];
    return collectLeafCategories(category.children ?? [], locale, group || localizedName(category, locale));
  });
}

/** Item as it arrives from the listings endpoints (brand is being moved to a relation). */
export interface BrandedItem {
  brand?: string | null;
  brandAr?: string | null;
  brandRef?: Named | null;
}

/** Brand name in the active locale: the Brand relation first, then the legacy scalars. */
export function localizedBrand(item: BrandedItem | null | undefined, locale: AppLocale): string {
  if (!item) return "";
  const fromRef = localizedName(item.brandRef, locale);
  if (fromRef) return fromRef;
  return localizedName({ name: item.brand, nameAr: item.brandAr }, locale);
}

/**
 * Origin of the backend that serves `/uploads/**`, derived from the API base
 * URL ("https://api.montralift.com/api/v1" -> "https://api.montralift.com").
 * Missing or relative API URL -> "" (paths stay relative, same-origin proxy),
 * so a missing env var never ships a localhost URL to production.
 */
export function apiOrigin(apiUrl: string | undefined = process.env.NEXT_PUBLIC_API_URL): string {
  if (!apiUrl || !/^https?:\/\//i.test(apiUrl)) return "";
  return apiUrl.replace(/\/+$/, "").replace(/\/api(\/v\d+)?$/i, "");
}

/**
 * Browser-usable URL for a stored image path. Absolute, protocol-relative,
 * data: and blob: URLs pass through; server-relative paths ("/uploads/x.jpg")
 * get the API origin.
 */
export function resolveImageUrl(
  path: string | null | undefined,
  apiUrl: string | undefined = process.env.NEXT_PUBLIC_API_URL,
): string | null {
  if (!path || typeof path !== "string") return null;
  const trimmed = path.trim();
  if (!trimmed) return null;
  if (/^(https?:|data:|blob:)/i.test(trimmed) || trimmed.startsWith("//")) return trimmed;
  const relative = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${apiOrigin(apiUrl)}${relative}`;
}

/** First image of an item (images is a JSON column: array, string or null). */
export function firstImageUrl(
  images: unknown,
  apiUrl: string | undefined = process.env.NEXT_PUBLIC_API_URL,
): string | null {
  if (Array.isArray(images)) {
    const first = images.find((img) => typeof img === "string" && img.trim());
    return resolveImageUrl(first as string | undefined, apiUrl);
  }
  if (typeof images === "string") return resolveImageUrl(images, apiUrl);
  return null;
}

/** Plural forms for one message, keyed by Intl.PluralRules category. `{n}` is the count. */
export interface PluralForms {
  zero: string;
  one: string;
  two: string;
  few: string;
  many: string;
  other: string;
}

/**
 * Pick the right plural form for `n` in the locale and fill `{n}`.
 * Zero always uses the `zero` form (English has no zero category, but "same
 * day" reads better than "0 days").
 */
export function pluralize(
  n: number,
  forms: PluralForms,
  locale: AppLocale,
  formatCount: (n: number) => string = String,
): string {
  const category = n === 0 ? "zero" : new Intl.PluralRules(locale).select(n);
  const template = forms[category as keyof PluralForms] ?? forms.other;
  return template.replace("{n}", formatCount(n));
}

/** At or below this stock a listing counts as "low stock" (0 = out of stock). */
export const LOW_STOCK_THRESHOLD = 5;

export type StockLevel = "out" | "low" | "ok";

export function stockLevel(stock: number | null | undefined): StockLevel {
  const n = Number(stock ?? 0);
  if (!Number.isFinite(n) || n <= 0) return "out";
  if (n <= LOW_STOCK_THRESHOLD) return "low";
  return "ok";
}

export type WholeNumberError = "required" | "number" | "integer" | "min";

export type WholeNumberResult =
  | { ok: true; value: number }
  | { ok: false; error: WholeNumberError; min: number };

/**
 * Validate a whole-number form field (price in whole pounds, stock, lead
 * time). Never truncates: "2.5" is an error, not 2. Accepts Arabic-Indic digits.
 */
export function parseWholeNumber(raw: string, min: number): WholeNumberResult {
  const normalized = raw
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  if (!normalized) return { ok: false, error: "required", min };
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return { ok: false, error: "number", min };
  const value = Number(normalized);
  if (!Number.isFinite(value)) return { ok: false, error: "number", min };
  if (!Number.isInteger(value)) return { ok: false, error: "integer", min };
  if (value < min) return { ok: false, error: "min", min };
  return { ok: true, value };
}
