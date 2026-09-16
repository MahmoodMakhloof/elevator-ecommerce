/**
 * Turn a stored asset path (logo, image) into something an <img> can load.
 *
 * The backend stores uploads either as absolute URLs ("https://api…/uploads/x.png")
 * or as API-relative paths ("/uploads/x.png"). Relative paths live on the API
 * host, not on this app's host, so they need the API origin in front.
 *
 * Pages used to inline this with a `|| "http://localhost:4422"` fallback, which
 * shipped a localhost URL to production whenever the env var was missing. Here a
 * missing/relative API URL just leaves the path relative (same-origin proxy).
 *
 * Pure (no React / window) so it is unit-testable.
 */
export function resolveAssetUrl(
  path: string | null | undefined,
  apiUrl: string | undefined = process.env.NEXT_PUBLIC_API_URL,
): string | null {
  if (!path) return null;
  const value = path.trim();
  if (!value) return null;
  if (/^(https?:|data:|blob:)/i.test(value) || value.startsWith("//")) return value;

  const relative = value.startsWith("/") ? value : `/${value}`;
  const base = apiBaseOrigin(apiUrl);
  return base ? `${base}${relative}` : relative;
}

/** "https://api.x.com/api/v1" -> "https://api.x.com"; relative/missing -> "". */
function apiBaseOrigin(apiUrl: string | undefined): string {
  if (!apiUrl || !/^https?:\/\//i.test(apiUrl)) return "";
  return apiUrl.replace(/\/+$/, "").replace(/\/api(\/v\d+)?$/i, "");
}
