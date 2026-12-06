import { BadRequestException } from "@nestjs/common";

/** Most photos one support reply may carry. */
export const MAX_REPLY_ATTACHMENTS = 4;

/**
 * What POST /upload/image returns: a public file under the `uploads/` prefix,
 * either on the API host (local driver) or the storage public base (S3), or
 * the legacy site-relative `/uploads/...` path. Same family as the
 * service-requests/maintenance UPLOAD_URL rule, narrowed to the uploads tree.
 */
export const REPLY_ATTACHMENT_URL =
  /^(?:https?:\/\/[^\s/?#]+(?:\/[A-Za-z0-9._~-]+)*)?\/uploads\/[A-Za-z0-9._\-/]+$/;

function originOf(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Validates and normalises reply attachments: trims, drops blanks and
 * duplicates, enforces the cap and refuses anything that is not one of our
 * uploads. `allowedOrigins` are the hosts our storage serves public files
 * from; an absolute URL on any other host is refused.
 */
export function normalizeReplyAttachments(
  input: unknown,
  allowedOrigins: Array<string | null | undefined>,
): string[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) throw new BadRequestException("attachments must be an array of uploaded image URLs");
  const origins = new Set(allowedOrigins.map(originOf).filter((o): o is string => !!o));
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") throw new BadRequestException("attachments must be an array of uploaded image URLs");
    const url = raw.trim();
    if (!url) continue;
    if (url.length > 500 || url.includes("..") || !REPLY_ATTACHMENT_URL.test(url)) {
      throw new BadRequestException("Each attachment must be an image uploaded through /upload/image");
    }
    if (/^https?:\/\//i.test(url) && !origins.has(originOf(url) ?? "")) {
      throw new BadRequestException("Each attachment must be an image uploaded through /upload/image");
    }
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
