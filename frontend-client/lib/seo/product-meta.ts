import { ORG_NAME_AR, clampDescription } from "./site";

/**
 * Search-result title and description for a product page.
 *
 * Search Console shows these pages ranking ~7 for model-and-price queries
 * ("سعر ماكينة مونتناري 10 حصان") with a CTR under 3%: the old title was the
 * product name plus its category and the full marketplace name, cut off
 * mid-word on mobile, and every description was the same boilerplate
 * sentence. Titles now lead with the name and answer the price question the
 * searcher asked; descriptions are unique per product.
 *
 * Only true claims: the price is shown only when the item is priced, stock
 * only when it is in stock. No return, authenticity or sourcing promise is
 * made here: those apply per order, not to a catalogue listing. Cash on
 * delivery is deliberately NOT claimed — the store takes bank transfer in
 * full or a deposit.
 */

export interface ProductMetaInput {
  name: string;
  nameAr?: string | null;
  brand?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  finalPrice?: number | null;
  category?: { name: string; nameAr?: string | null } | null;
  stockAvailability?: { isAvailable?: boolean; totalStock?: number } | null;
}

/** Google shows ~60 characters of a title on mobile before truncating. */
const TITLE_MAX = 60;
const BRAND_SUFFIX = ` | ${ORG_NAME_AR}`;

const formatEgp = (n: number) => `${Math.round(n).toLocaleString("en-US")} ج.م`;

const displayName = (i: ProductMetaInput) => (i.nameAr || i.name).replace(/\s+/g, " ").trim();

const isPriced = (i: ProductMetaInput) => typeof i.finalPrice === "number" && i.finalPrice > 0;

const inStock = (i: ProductMetaInput) =>
  Boolean(i.stockAvailability?.isAvailable ?? (i.stockAvailability?.totalStock ?? 0) > 0);

export function productTitle(item: ProductMetaInput): string {
  // A written title wins, except that a live price beats any copy: the price
  // is the answer the searcher typed "سعر" for.
  const written = item.seoTitle?.trim();
  if (written && !isPriced(item)) return written;
  const name = displayName(item);
  const core = isPriced(item)
    ? `${name} — السعر ${formatEgp(item.finalPrice!)}`
    : `${name} — السعر والمواصفات`;
  // The brand suffix is the first thing to go: a truncated product name costs
  // more clicks than a missing "| مونترا".
  if ((core + BRAND_SUFFIX).length <= TITLE_MAX) return core + BRAND_SUFFIX;
  if (core.length <= TITLE_MAX) return core;
  return name.length <= TITLE_MAX ? name : `${name.slice(0, TITLE_MAX - 1).trim()}…`;
}

export function productDescription(item: ProductMetaInput): string {
  const written = item.seoDescription?.trim();
  // A written description wins, but the live price and stock lead it: every
  // product got hand-written copy in the 2026-10 catalogue rewrite, and that
  // copy (rightly) names no price, so priced products lost "السعر … — متوفر"
  // from their search snippet.
  if (written) {
    if (!isPriced(item)) return clampDescription(written, 160);
    const lead = `السعر ${formatEgp(item.finalPrice!)}${inStock(item) ? " — متوفر" : ""}.`;
    return clampDescription(`${lead} ${written}`, 160);
  }
  const name = displayName(item);
  const category = item.category ? item.category.nameAr || item.category.name : null;

  const lead = isPriced(item)
    ? `سعر ${name} في مصر ${formatEgp(item.finalPrice!)}${inStock(item) ? " — متوفر" : ""}.`
    : `اعرف سعر ${name} في مصر واطلب عرض سعر من ${ORG_NAME_AR}.`;
  // No brand: the catalogue's `brand` field largely holds the names of the
  // stores the catalogue was sourced from, not manufacturers — publishing it
  // would name a supplier in Google's snippet. The product name already
  // carries the real manufacturer (مونتناري، سيكور، شنايدر…).
  const context = category ? `من قسم ${category}` : "";
  const promise = "الدفع بتحويل بنكي كامل أو بعربون.";

  return clampDescription([lead, context && `${context}.`, promise].filter(Boolean).join(" "));
}
