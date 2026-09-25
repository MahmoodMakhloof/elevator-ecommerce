/**
 * Authored buying-guide content for category landing pages.
 *
 * Every category page had a one-line fallback description and a product grid —
 * nothing a searcher (or Google) could learn from. This is the expert layer:
 * what the part does, how to choose one, what to compare, and the questions
 * buyers actually search.
 *
 * Prices are NEVER authored here. Anything priced on the page comes from the
 * live catalogue at render time, so a guide can never quote a stale or invented
 * number; `validateCategoryContent` rejects currency in authored text.
 */

export interface CategoryTable {
  headers: string[];
  rows: string[][];
}

export interface CategorySection {
  headingAr: string;
  paragraphs: string[];
  bullets?: string[];
  table?: CategoryTable;
}

export interface CategoryFaq {
  q: string;
  a: string;
}

export interface CategoryContent {
  /** Must equal the category's slug in the catalogue. */
  slug: string;
  /** Search-shaped H1 — may differ from the catalogue's short category name. */
  h1Ar: string;
  /** ≤ 60 chars: what Google shows before truncating. */
  metaTitleAr: string;
  /** ≤ 155 chars. */
  metaDescriptionAr: string;
  /** Shown above the product grid — keep it short (≤ 60 words). */
  leadAr: string;
  /** The buying guide, rendered below the product grid. */
  sections: CategorySection[];
  faq: CategoryFaq[];
  /** Guide slugs (content/guides) for maintenance/fault internal links. */
  relatedGuides: string[];
  /** Sibling category slugs worth linking. */
  relatedCategories: string[];
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * Titles may say "{year}" so "أسعار … 2026" never goes stale; the page swaps in
 * the current year at render time.
 */
export const withYear = (s: string, year = new Date().getFullYear()) =>
  s.replaceAll("{year}", String(year));

export function contentWordCount(c: CategoryContent): number {
  const parts = [
    c.leadAr,
    ...c.sections.flatMap((s) => [
      s.headingAr,
      ...s.paragraphs,
      ...(s.bullets ?? []),
      ...(s.table ? [...s.table.headers, ...s.table.rows.flat()] : []),
    ]),
    ...c.faq.flatMap((f) => [f.q, f.a]),
  ];
  return parts.reduce((n, p) => n + words(p), 0);
}

/** Currency in authored text means a hand-typed price, which goes stale. */
const CURRENCY = /(ج\.م|جنيه|EGP|LE\b|\$)/;

/**
 * The quality gate from the SEO program spec: a category page ships only if it
 * carries real, unique substance. Throws with the offending slug so a failing
 * build names the page to fix.
 */
export function validateCategoryContent(
  all: CategoryContent[],
  knownGuideSlugs: string[],
): void {
  const seen = { slug: new Set<string>(), h1: new Set<string>(), title: new Set<string>() };
  for (const c of all) {
    const fail = (why: string) => {
      throw new Error(`category content "${c.slug}": ${why}`);
    };
    if (seen.slug.has(c.slug)) fail("duplicate slug");
    if (seen.h1.has(c.h1Ar)) fail("duplicate h1");
    if (seen.title.has(c.metaTitleAr)) fail("duplicate meta title");
    seen.slug.add(c.slug);
    seen.h1.add(c.h1Ar);
    seen.title.add(c.metaTitleAr);

    if (withYear(c.metaTitleAr).length > 60) fail(`meta title is ${withYear(c.metaTitleAr).length} chars (max 60)`);
    if (c.metaDescriptionAr.length > 155) fail(`meta description is ${c.metaDescriptionAr.length} chars (max 155)`);
    if (words(c.leadAr) > 60) fail("lead is longer than 60 words");
    if (contentWordCount(c) < 400) fail(`only ${contentWordCount(c)} words (min 400)`);
    if (c.sections.length < 3) fail("needs at least 3 guide sections");
    if (c.faq.length < 4) fail("needs at least 4 FAQs");

    const text = JSON.stringify(c);
    if (CURRENCY.test(text)) fail("authored text contains a currency/price — prices must come from the live catalogue");

    for (const g of c.relatedGuides) if (!knownGuideSlugs.includes(g)) fail(`unknown related guide "${g}"`);
    for (const s of c.sections)
      if (s.table && s.table.rows.some((r) => r.length !== s.table!.headers.length))
        fail(`table in "${s.headingAr}" has a row with the wrong column count`);
  }
}
