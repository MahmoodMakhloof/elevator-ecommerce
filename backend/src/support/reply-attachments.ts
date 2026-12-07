import { BadRequestException } from "@nestjs/common";

/** Most photos one support reply may carry. */
export const MAX_REPLY_ATTACHMENTS = 4;

/** Image files only: what POST /upload/image stores. */
export const REPLY_ATTACHMENT_EXT = /\.(?:jpe?g|png|webp|gif)$/i;

/**
 * Shape check (DTO): a public image under an `uploads/` tree, either absolute
 * or the legacy site-relative `/uploads/...` path, ending in an image
 * extension. The host and base path are checked by normalizeReplyAttachments
 * against the full public bases (prefix match), not here.
 */
export const REPLY_ATTACHMENT_URL =
  /^(?:https?:\/\/[^\s/?#]+(?:\/[A-Za-z0-9._~-]+)*)?\/uploads\/[A-Za-z0-9._\-/]+\.(?:jpe?g|png|webp|gif)$/i;

/** The file part after `uploads/`: plain segments, no traversal, an image extension. */
const UPLOAD_FILE = /^[A-Za-z0-9_-][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/;

/**
 * `<base>/uploads/` for each public base our storage serves uploads from (the
 * storage public base URL, the API host). Anything that is not an absolute
 * http(s) URL is dropped.
 */
export function uploadPrefixes(bases: Array<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const raw of bases) {
    const b = String(raw ?? '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\/[^\s/?#]+/i.test(b)) continue;
    out.add(b.endsWith('/uploads') ? `${b}/` : `${b}/uploads/`);
  }
  return [...out];
}

/**
 * Validates and normalises reply attachments: trims, drops blanks and
 * duplicates, enforces the cap and refuses anything that is not one of our
 * uploaded images. `allowedBases` are the full public bases (scheme, host and
 * path) our storage serves files from: an absolute URL must START WITH
 * `<base>/uploads/` (string prefix — a look-alike host or another path on the
 * same host does not pass); the legacy relative `/uploads/<file>` stays valid.
 * Only jpg/jpeg/png/webp/gif files.
 */
export function normalizeReplyAttachments(
  input: unknown,
  allowedBases: Array<string | null | undefined>,
): string[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) throw new BadRequestException("attachments must be an array of uploaded image URLs");
  const prefixes = uploadPrefixes(allowedBases);
  const bad = () => new BadRequestException("Each attachment must be an image uploaded through /upload/image");
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") throw new BadRequestException("attachments must be an array of uploaded image URLs");
    const url = raw.trim();
    if (!url) continue;
    if (url.length > 500 || url.includes("..") || url.includes("\\") || !REPLY_ATTACHMENT_URL.test(url)) throw bad();
    let file: string | null = null;
    if (url.startsWith("/uploads/")) {
      file = url.slice("/uploads/".length);
    } else {
      const prefix = prefixes.find((p) => url.startsWith(p));
      if (prefix) file = url.slice(prefix.length);
    }
    if (file === null || !UPLOAD_FILE.test(file) || !REPLY_ATTACHMENT_EXT.test(file)) throw bad();
    if (!out.includes(url)) out.push(url);
  }
  if (out.length > MAX_REPLY_ATTACHMENTS) {
    throw new BadRequestException(`At most ${MAX_REPLY_ATTACHMENTS} photos per reply`);
  }
  return out;
}

/** Reads the stored JSON column back as a clean string[]. */
export function readReplyAttachments(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string" && v.length > 0);
}

/**
 * SupportTicket.attachments arrives as a JSON array string (what the apps
 * send), a plain array, or (old clients) a single URL. Returns the raw list
 * for normalizeReplyAttachments; anything else is refused there.
 */
export function parseTicketAttachments(value: unknown): unknown {
  if (value === undefined || value === null || value === "") return [];
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      return JSON.parse(text);
    } catch {
      throw new BadRequestException("attachments must be a JSON array of uploaded image URLs");
    }
  }
  return [text];
}
