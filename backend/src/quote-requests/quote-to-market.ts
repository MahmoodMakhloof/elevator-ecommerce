/**
 * Unpriced cart lines → open-market request lines (QuoteToMarketService).
 * Pure; specs in quote-to-market.spec.ts.
 */

export interface CartItemFacts {
  id: string;
  name: string;
  nameAr: string | null;
  brand: string | null;
  categoryId: string | null;
  slug?: string | null;
}

export interface MarketLine {
  kind: 'PART';
  name: string;
  quantity: number;
  brand?: string;
  categoryId?: string;
  notes?: string;
}

/** Same item twice → one line; names prefer Arabic; at most `max` lines. */
export function cartToMarketLines(
  cart: Array<{ itemId: string; quantity: number }>,
  items: Map<string, CartItemFacts>,
  max = 30,
): MarketLine[] {
  const qty = new Map<string, number>();
  for (const l of cart) {
    if (!items.has(l.itemId)) continue;
    const q = Math.max(1, Math.floor(Number(l.quantity) || 1));
    qty.set(l.itemId, (qty.get(l.itemId) ?? 0) + q);
  }
  return [...qty.entries()].slice(0, max).map(([itemId, quantity]) => {
    const it = items.get(itemId)!;
    const line: MarketLine = {
      kind: 'PART',
      name: (it.nameAr || it.name).slice(0, 200),
      quantity: Math.min(quantity, 100_000),
    };
    if (it.brand) line.brand = it.brand.slice(0, 100);
    if (it.categoryId) line.categoryId = it.categoryId;
    line.notes = `من كتالوج مونترا${it.slug ? `: ${it.slug}` : ''}`.slice(0, 1000);
    return line;
  });
}
