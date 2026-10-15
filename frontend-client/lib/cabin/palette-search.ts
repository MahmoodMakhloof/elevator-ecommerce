/**
 * Matching for the studio's command palette (Ctrl+K): forgiving of case,
 * Arabic letter variants and diacritics, every typed word must appear.
 * Pure.
 */

/** Lower-case, no Arabic diacritics/tatweel, unified alef / yaa / taa marbuta, single spaces. */
export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[_\-–—·,،]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface PaletteEntry<T = unknown> {
  id: string;
  /** Everything the entry can be found by (names in both languages, codes, tags…). */
  haystack: string;
  /** Lower ranks first among equal matches (e.g. tools before finishes). */
  rank: number;
  data: T;
}

/**
 * Entries whose haystack contains every word of the query, best first: a word
 * matching at the start of the text or of a word scores higher.
 */
export function searchPalette<T>(entries: Array<PaletteEntry<T>>, query: string, limit = 40): Array<PaletteEntry<T>> {
  const words = normalizeSearch(query).split(" ").filter(Boolean);
  if (!words.length) return entries.slice().sort((a, b) => a.rank - b.rank).slice(0, limit);
  const scored: Array<{ e: PaletteEntry<T>; score: number }> = [];
  for (const e of entries) {
    const hay = normalizeSearch(e.haystack);
    let score = 0;
    let ok = true;
    for (const w of words) {
      const at = hay.indexOf(w);
      if (at < 0) {
        ok = false;
        break;
      }
      score += at === 0 ? 3 : hay[at - 1] === " " ? 2 : 1;
    }
    if (ok) scored.push({ e, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.e.rank - b.e.rank)
    .slice(0, limit)
    .map((s) => s.e);
}
