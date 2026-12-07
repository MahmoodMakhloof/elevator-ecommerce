/**
 * Unpriced cart lines. A product no supplier prices right now cannot be
 * checked out; since v11 such lines sit in the cart's quote section and go out
 * as one batch quote request (lib/quotes/cart-mode, app/cart/quote →
 * POST /market/requests/batch).
 * The old manual quote requests (Montra priced the cart by hand) are removed
 * and their data archived (docs/ARCHIVE.md).
 */

/** A line with no positive price needs quotes from traders. */
export const lineNeedsQuote = (line: { price: number }) => !(line.price > 0);

/** True when at least one line of the cart has no price. */
export const cartNeedsQuote = (lines: { price: number }[]) => lines.some(lineNeedsQuote);
