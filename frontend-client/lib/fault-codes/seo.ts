/**
 * URLs, hreflang and JSON-LD for the fault-code pages (pure; unit-tested).
 * English is the same page with ?lang=en, rendered on the server in English,
 * so both languages have their own crawlable URL.
 */
import { SITE_URL } from "@/lib/seo/site";

export type FcLang = "ar" | "en";

export const langOf = (v: unknown): FcLang => (v === "en" ? "en" : "ar");

/** Raw path (Next <Link> encodes it). */
export function faultPath(...parts: string[]): string {
  return ["/fault-codes", ...parts].join("/").replace(/\/+$/, "");
}

/** Absolute, encoded URL of a path in a language. */
export function faultUrl(path: string, lang: FcLang): string {
  const encoded = path
    .split("/")
    .map((s) => (s ? encodeURIComponent(decodeURIComponent(s)) : s))
    .join("/");
  return `${SITE_URL}${encoded}${lang === "en" ? "?lang=en" : ""}`;
}

/** canonical + hreflang (ar, en, x-default) for Next metadata. */
export function faultAlternates(path: string, lang: FcLang) {
  return {
    canonical: faultUrl(path, lang),
    languages: { ar: faultUrl(path, "ar"), en: faultUrl(path, "en"), "x-default": faultUrl(path, "ar") },
  };
}

export function codeJsonLd(input: {
  url: string;
  lang: FcLang;
  question: string;
  meaning: string;
  causes: string[];
  steps: string[];
  title: string;
}) {
  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: input.lang,
    mainEntity: [
      { "@type": "Question", name: input.question, acceptedAnswer: { "@type": "Answer", text: input.meaning } },
      ...(input.causes.length
        ? [
            {
              "@type": "Question",
              name: input.lang === "en" ? "What are the probable causes?" : "ما الأسباب المحتملة؟",
              acceptedAnswer: { "@type": "Answer", text: input.causes.join(" — ") },
            },
          ]
        : []),
    ],
  };
  if (!input.steps.length) return [faq];
  const howTo = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    inLanguage: input.lang,
    name: input.title,
    url: input.url,
    step: input.steps.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
  };
  return [faq, howTo];
}

/** Sitemap rows: the hub, every brand, model and code that has a reviewed code (none while empty). */
export function faultSitemapEntries(paths: Array<{ brand: string; model: string; code: string; updatedAt?: string }>) {
  if (!paths.length) return [];
  const seen = new Map<string, string | undefined>();
  const bump = (p: string, at?: string) => {
    const prev = seen.get(p);
    if (!seen.has(p) || (at && (!prev || at > prev))) seen.set(p, at);
  };
  for (const r of paths) {
    bump(faultPath(), r.updatedAt);
    bump(faultPath(r.brand), r.updatedAt);
    bump(faultPath(r.brand, r.model), r.updatedAt);
    bump(faultPath(r.brand, r.model, r.code), r.updatedAt);
  }
  return [...seen.entries()].map(([p, at]) => {
    const depth = p.split("/").length - 2; // 0 hub, 1 brand, 2 model, 3 code
    return {
      url: faultUrl(p, "ar"),
      ...(at ? { lastModified: at } : {}),
      changeFrequency: "monthly" as const,
      priority: depth === 3 ? 0.6 : 0.7,
      alternates: { languages: { ar: faultUrl(p, "ar"), en: faultUrl(p, "en") } },
    };
  });
}
