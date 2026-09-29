/**
 * A chat part's price, or null when there is nothing real to show. Most of the
 * catalog has no supplier offer, so the API reports 0; the product page hides
 * the price and the order button for those items, and the chat must do the same.
 */
export function displayablePrice(price: unknown): number | null {
  const n = typeof price === "number" ? price : typeof price === "string" && price.trim() ? Number(price) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}
