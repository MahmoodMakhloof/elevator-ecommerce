/**
 * Unpriced cart lines. A product no supplier prices right now cannot be
 * checked out; the cart sends those lines to the open market instead
 * (components/quote/SendUnpricedToMarket.tsx → POST /quote-requests/to-market).
 * The old manual quote requests (Montra priced the cart by hand) are removed
 * and their data archived (docs/ARCHIVE.md).
 */

/** A line with no positive price needs quotes from traders. */
export const lineNeedsQuote = (line: { price: number }) => !(line.price > 0);

/** True when at least one line of the cart has no price. */
export const cartNeedsQuote = (lines: { price: number }[]) => lines.some(lineNeedsQuote);
