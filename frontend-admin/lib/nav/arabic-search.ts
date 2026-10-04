const DIACRITICS = /[ً-ْٰـ]/g; // harakat, superscript alef, tatweel

export function normalizeArabic(s: string): string {
  return s
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** 100 exact, 80 prefix, 60 word-prefix, 40 substring, 30 all tokens present, 0 none. */
export function matchScore(query: string, haystacks: string[]): number {
  const q = normalizeArabic(query);
  if (!q) return 1;
  const tokens = q.split(" ");
  let best = 0;
  for (const h of haystacks) {
    const n = normalizeArabic(h);
    let s = 0;
    if (n === q) s = 100;
    else if (n.startsWith(q)) s = 80;
    else if (n.split(" ").some((w) => w.startsWith(q))) s = 60;
    else if (n.includes(q)) s = 40;
    else if (tokens.length > 1 && tokens.every((t) => n.includes(t))) s = 30;
    if (s > best) best = s;
  }
  return best;
}

/** Stable: equal scores keep input order. Empty query → items unchanged. */
export function rankByQuery<T>(items: T[], query: string, fields: (t: T) => string[]): T[] {
  if (!normalizeArabic(query)) return items;
  return items
    .map((item, i) => ({ item, i, s: matchScore(query, fields(item)) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((r) => r.item);
}
