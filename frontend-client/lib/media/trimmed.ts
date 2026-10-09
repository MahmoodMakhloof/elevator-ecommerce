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
