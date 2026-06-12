/**
 * Escape a value for safe interpolation into an HTML template.
 *
 * Server-rendered documents (invoices, delivery notes, commission invoices)
 * are returned as raw HTML strings and injected into the DOM client-side via
 * `dangerouslySetInnerHTML` / `document.write`. Any user- or trader-controlled
 * field embedded in that markup (customer name/phone, product name/SKU, …)
 * must be escaped to prevent stored XSS.
 *
 * Numbers/null/undefined are coerced to a safe string.
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
