/**
 * Shared helpers for the content pages (banners, blog).
 */

/**
 * Uploaded images are stored as API-relative paths ("/uploads/…"); absolute
 * URLs pass through. Only used for previews — the stored value never changes.
 */
export function fullImageUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
  return base.replace("/api/v1", "") + path;
}
