/**
 * Thin, pure link between the store (new parts) and the used market:
 * «بدائل مستعملة» on an unavailable product and «متوفر جديد في المتجر» on a
 * used listing. Used listings carry no catalog item id (sellers type free
 * text), so matching is deterministic text matching on the open market's
 * Arabic-aware tokens (open-market/market-match.ts) plus a brand rule.
 * No I/O, no store pricing code, no supplier data (spec: store-used-match.spec.ts).
 */
import { matchScore, normalizeText, tokens } from '../open-market/market-match';

/** Minimum share of the product's name tokens found in a used listing. */
export const USED_ALT_MIN_SCORE = 0.5;
/** Minimum share of a used listing's tokens found in a store product. */
export const NEW_EQUIV_MIN_SCORE = 0.6;
export const USED_ALT_LIMIT = 6;

/** Words that describe the listing's state, not the part: ignored when matching. */
const STATE_WORDS = new Set(['مستعمل', 'مستعمله', 'استعمال', 'فائض', 'جديد', 'جديده', 'بحاله', 'ممتازه', 'used', 'new', 'surplus', 'like']);

/** Part-describing tokens of free text (state words removed). */
export function partTokens(...texts: Array<string | null | undefined>): string[] {
  return tokens(texts.filter(Boolean).join(' ')).filter((w) => !STATE_WORDS.has(w));
}

function brandsEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = normalizeText(a);
  const y = normalizeText(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
}

/** Both brands known and clearly different → not the same product. Unknown on either side → neutral. */
export function brandsConflict(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!normalizeText(a) && !!normalizeText(b) && !brandsEqual(a, b);
}

export interface StoreItemLike {
  id: string;
  name: string;
  nameAr?: string | null;
  brand?: string | null;
}

export interface UsedListingLike {
  id: string;
  title: string;
  brand?: string | null;
  model?: string | null;
  publishedAt?: Date | null;
}

/** 0..1: how well a used listing stands in for a store product (0 when brands conflict). */
export function usedAlternativeScore(item: StoreItemLike, l: UsedListingLike): number {
  if (brandsConflict(item.brand, l.brand)) return 0;
  const q = partTokens(item.name, item.nameAr);
  if (!q.length) return 0;
  const base = matchScore(q, partTokens(l.title, l.brand, l.model).join(' '));
  return Math.min(1, base + (brandsEqual(item.brand, l.brand) ? 0.1 : 0));
}

/** Best used listings for a product: score ≥ min, best first, newest then id on ties, at most `limit`. */
export function rankUsedAlternatives<T extends UsedListingLike>(item: StoreItemLike, listings: T[], limit = USED_ALT_LIMIT, min = USED_ALT_MIN_SCORE): Array<T & { score: number }> {
  return listings
    .map((l) => ({ ...l, score: Math.round(usedAlternativeScore(item, l) * 100) / 100 }))
    .filter((l) => l.score >= min)
    .sort((a, b) => b.score - a.score || (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0) || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** 0..1: how well a store product matches a used listing (0 when brands conflict). */
export function newEquivalentScore(l: UsedListingLike, item: StoreItemLike): number {
  if (brandsConflict(item.brand, l.brand)) return 0;
  const q = partTokens(l.title, l.brand, l.model);
  if (!q.length) return 0;
  return matchScore(q, partTokens(item.name, item.nameAr, item.brand).join(' '));
}

/** The best in-stock, priced store product for a used listing, or null. */
export function pickNewEquivalent<T extends StoreItemLike & { inStock: boolean; price: number }>(l: UsedListingLike, items: T[], min = NEW_EQUIV_MIN_SCORE): (T & { score: number }) | null {
  const ranked = items
    .filter((i) => i.inStock && i.price > 0)
    .map((i) => ({ ...i, score: Math.round(newEquivalentScore(l, i) * 100) / 100 }))
    .filter((i) => i.score >= min)
    .sort((a, b) => b.score - a.score || a.price - b.price || a.id.localeCompare(b.id));
  return ranked[0] ?? null;
}
