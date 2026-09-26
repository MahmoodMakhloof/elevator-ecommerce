/** Admin-side helpers for the payment settings (mirror backend rules). */

const EXAMPLE_ORDER_TOTAL = 10000;

/** "طلب بـ 10,000 ج → عربون 2,500 ج" — null while the percent is not 1..99. */
export function depositExample(
  percentInput: string | number,
): { orderTotal: number; deposit: number; balance: number } | null {
  const percent = typeof percentInput === "number" ? percentInput : Number(percentInput);
  if (percentInput === "" || !Number.isFinite(percent) || percent < 1 || percent > 99) return null;
  const deposit = Math.round((EXAMPLE_ORDER_TOTAL * percent) / 100);
  return { orderTotal: EXAMPLE_ORDER_TOTAL, deposit, balance: EXAMPLE_ORDER_TOTAL - deposit };
}

/** Same rule as backend isValidInstapayLink: https, host ipn.eg or *.instapay.com.eg. */
export function isValidInstapayLink(url: string): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed === "" || trimmed.length > 500) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return false;
  const host = parsed.hostname.toLowerCase();
  return host === "ipn.eg" || host.endsWith(".instapay.com.eg");
}
