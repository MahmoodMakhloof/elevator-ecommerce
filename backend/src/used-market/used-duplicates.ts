/**
 * Duplicate photos on used listings. Every upload already has its SHA-256
 * (uploaded_assets.sha256), so the check is an exact content hash: a
 * perceptual (average) hash would need a JPEG decoder, i.e. a new dependency.
 *  - the same seller reusing a photo of one of their own live listings → blocked
 *    (409 USED_DUPLICATE_PHOTO: «علّم الإعلان القديم مباع أو عدّله بدل نشره مرة أخرى»);
 *  - a photo already in ANOTHER seller's listing → published, flagged for the admin
 *    (`duplicateFlag`, `duplicateOfId`, admin notice).
 * Pure (spec: used-duplicates.spec.ts).
 */

/** The stored file name of one of our uploads (last path segment, no query). */
export function uploadFilename(url: string): string | null {
  try {
    const path = /^https?:\/\//i.test(url) ? new URL(url).pathname : url.split('?')[0];
    const name = decodeURIComponent(path.split('/').pop() ?? '');
    return /^[\w.-]{3,120}$/.test(name) ? name : null;
  } catch {
    return null;
  }
}

export interface ExistingHash {
  listingId: string;
  sellerUserId: string;
  sha256: string;
  /** The other listing is live (PENDING_REVIEW/ACTIVE/RESERVED and not removed/hidden). */
  live: boolean;
}

export type DuplicateDecision =
  | { block: true; listingId: string }
  | { block: false; flagOf: string | null };

/**
 * `hashes`: the new listing's photo hashes. `existing`: rows with any of those
 * hashes (other listings only). The seller's own live listing blocks; another
 * seller's listing (live or not) flags.
 */
export function duplicateDecision(hashes: string[], existing: ExistingHash[], sellerUserId: string): DuplicateDecision {
  const set = new Set(hashes);
  const hits = existing.filter((e) => set.has(e.sha256));
  const own = hits.find((e) => e.sellerUserId === sellerUserId && e.live);
  if (own) return { block: true, listingId: own.listingId };
  const other = hits.find((e) => e.sellerUserId !== sellerUserId);
  return { block: false, flagOf: other?.listingId ?? null };
}
