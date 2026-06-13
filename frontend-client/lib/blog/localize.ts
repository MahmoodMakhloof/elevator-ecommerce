import type { Locale } from "@/lib/i18n";
import type { BlogPost, BlogCategory } from "./types";

/** Pick the active-locale value, falling back to the base (English) field. */
export function pick(locale: Locale, base?: string | null, ar?: string | null): string {
  if (locale === "ar") return (ar && ar.trim() !== "" ? ar : base) || "";
  return base || "";
}

export function postTitle(p: BlogPost, locale: Locale) {
  return pick(locale, p.title, p.titleAr);
}

export function postExcerpt(p: BlogPost, locale: Locale) {
  return pick(locale, p.excerpt, p.excerptAr);
}

export function postContent(p: BlogPost, locale: Locale) {
  return pick(locale, p.content, p.contentAr);
}

export function categoryName(c: BlogCategory, locale: Locale) {
  return pick(locale, c.name, c.nameAr);
}

/** Resolve a possibly-relative image path against the API host. */
export function fullImageUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const base =
    (typeof window === "undefined" ? process.env.API_URL : null) ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:4422/api/v1";
  return base.replace("/api/v1", "") + path;
}

export function formatDate(value: string | null | undefined, locale: Locale): string {
  if (!value) return "";
  try {
    return new Date(value).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return "";
  }
}
