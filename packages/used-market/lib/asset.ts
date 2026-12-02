/** USED-MARKET — pure helper (server and client): an absolute URL for a stored upload. Same file in frontend-trader. */
const API_BASE =
  (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

/** An absolute URL for a stored upload ("/uploads/x.webp" lives on the API host). */
export function assetUrl(path: string | null | undefined): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  try {
    return `${new URL(process.env.NEXT_PUBLIC_API_URL || API_BASE).origin}${path.startsWith("/") ? "" : "/"}${path}`;
  } catch {
    return path;
  }
}

