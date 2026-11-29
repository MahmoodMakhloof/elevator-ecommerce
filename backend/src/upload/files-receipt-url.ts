/**
 * Payment-receipt URLs. Every receipt a customer attaches (wallet top-up,
 * cabin deposit, service request) must be one our own /upload/receipt
 * endpoint produced: `<BACKEND_URL>/api/v1/files/receipts/<filename>`, where
 * the filename is the random name UploadService.uploadReceipt generates.
 *
 * A free-form URL would let a customer point staff at any external image (or
 * at another customer's receipt), and FilesController could not authorise it.
 */

/** The random filenames uploadReceipt writes — nothing else is addressable. */
export const RECEIPT_FILENAME_PATTERN = /^[0-9]+-[a-f0-9]+\.(jpg|png|webp|gif)$/;

/**
 * A receipt URL as stored: optional scheme+host (BACKEND_URL differs per
 * environment), then exactly our receipts path and a generated filename.
 */
export const RECEIPT_URL =
  /^(?:https?:\/\/[^\s/?#]+)?\/{1,2}api\/v1\/files\/receipts\/[0-9]+-[a-f0-9]+\.(?:jpg|png|webp|gif)$/;

export const RECEIPT_URL_MESSAGE =
  "Receipt must be a file uploaded through /upload/receipt";

/** The URL path a stored receipt URL must end with to be `filename`. */
export function receiptPathFor(filename: string): string {
  // API_PREFIX is "/api/v1" in every .env; strip slashes so the join never
  // yields "//api/v1/…", which no stored receipt URL ends with.
  const prefix = (process.env.API_PREFIX || "api/v1").replace(/^\/+|\/+$/g, "");
  return `/${prefix}/files/receipts/${filename}`;
}

/**
 * True when `stored` addresses exactly `filename` under our receipts path —
 * the whole path, not just a `/<filename>` suffix, so a URL on some other
 * path (or host path segment) that merely ends in the same name never counts.
 */
export function isReceiptUrlFor(stored: string | null | undefined, filename: string): boolean {
  if (!stored) return false;
  const expected = receiptPathFor(filename);
  if (stored === expected) return true;
  try {
    const url = new URL(stored);
    // Uploads made with API_PREFIX="/api/v1" were issued as "host//api/v1/…".
    return url.pathname.replace(/^\/+/, "/") === expected && !url.search && !url.hash;
  } catch {
    return false;
  }
}

/**
 * Verification documents: same generated file names as receipts, served from
 * /files/verification/<file>. The stored URL is the path only (no host), so it
 * survives a domain change and is never echoed from client input.
 */
export const VERIFICATION_URL = /^\/api\/v1\/files\/verification\/([0-9]+-[a-f0-9]+\.(?:jpg|png|webp|gif))$/;

export function verificationDocPathFor(filename: string): string {
  const prefix = (process.env.API_PREFIX || "api/v1").replace(/^\/+|\/+$/g, "");
  return `/${prefix}/files/verification/${filename}`;
}

/** The file name of a verification document URL we issued, or null. */
export function verificationDocFilename(url: unknown): string | null {
  if (typeof url !== "string") return null;
  let path = url;
  try {
    if (/^https?:\/\//.test(url)) {
      const u = new URL(url);
      if (u.search || u.hash) return null;
      path = u.pathname;
    }
  } catch {
    return null;
  }
  const name = path.slice(path.lastIndexOf("/") + 1);
  return RECEIPT_FILENAME_PATTERN.test(name) && path === verificationDocPathFor(name) ? name : null;
}
