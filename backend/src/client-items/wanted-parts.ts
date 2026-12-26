/**
 * «القطع المناسبة»: the products behind the parts a fault names (packages/guides/buy.ts). A part is asked for by its
 * shelf (category address) and, on a mixed shelf, the words its name carries: `contactors`, `rope-attachments~شداد`.
 */
export interface WantedPart {
  shelf: string;
  /** Every one must be in the product's Arabic name. */
  words: string[];
}

/** One answer reads this many parts at most: a page prices every product it lists. */
export const MAX_WANTED = 16;
const SHELF = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** `want=a,b~x y` (repeated or comma-separated), in order; what is not a part is left out as null, so places keep. */
export function parseWanted(raw?: string | string[]): (WantedPart | null)[] {
  const parts = (Array.isArray(raw) ? raw : [raw ?? '']).flatMap((r) => String(r).split(',')).map((s) => s.trim()).filter(Boolean);
  return parts.slice(0, MAX_WANTED).map((p) => {
    const [shelf, words = ''] = p.split('~');
    if (shelf.length > 64 || !SHELF.test(shelf)) return null;
    return { shelf, words: words.split(/\s+/).filter(Boolean).map((w) => w.slice(0, 30)).slice(0, 4) };
  });
}
