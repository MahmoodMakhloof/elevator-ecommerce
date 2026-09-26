/**
 * Same rule as the backend's isValidInstapayLink. The server already drops a
 * bad link; this second check means a tampered or stale value can never
 * render as a "pay now" button or QR code.
 */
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
