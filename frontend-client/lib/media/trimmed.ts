/**
 * Product photos scraped from the source shop were padded to a square with
 * white bands baked into the file (about half the catalogue), so even with
 * `object-cover` they sit in a white box. The `/trimmed/...` route serves the
 * same upload with that border cut off; this maps an upload URL onto it.
 *
 * Only uploads (`/uploads/...`, absolute on the API host or relative) are
 * rewritten. Anything else, such as a local `/media/...` file, is returned
 * as-is.
 */
const UPLOAD_PATH = /^(?:https?:\/\/[^/]+)?(\/uploads\/[^?#]+)$/i;

export function trimmedSrc(src: string): string {
  const match = UPLOAD_PATH.exec(src.trim());
  return match ? `/trimmed${match[1]}` : src;
}

/**
 * Absolute URL for an upload as published to crawlers (JSON-LD, Open Graph).
 * The API host answers every request with `X-Robots-Tag: noindex`, which
 * also bars its /uploads files from Google Images and from product rich
 * results; the same file served through this site's /trimmed route carries
 * no such header and loses the white border too.
 */
export function publicImageUrl(src: string, siteUrl: string): string {
  const trimmed = trimmedSrc(src);
  return trimmed.startsWith("/") ? `${siteUrl}${trimmed}` : trimmed;
}
