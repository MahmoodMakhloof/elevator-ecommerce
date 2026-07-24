/**
 * Build a URL slug that PRESERVES Arabic (and other Unicode) letters instead of
 * romanising them — e.g. "كالون باب نصف اوتماتيك" -> "كالون-باب-نصف-اوتماتيك".
 *
 * The category slugifier deliberately falls back to a random id for Arabic; for
 * product URLs we want the Arabic keyword IN the path (SEO), so this keeps every
 * letter/number and turns any run of separators/punctuation into a single hyphen.
 * May return '' when the input has no slug-able characters — callers must apply a
 * fallback (e.g. an id-based slug) in that case.
 */
const MAX_SLUG_LEN = 120;

export function slugifyArabic(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .normalize('NFKC')
    .toLowerCase()
    // Strip Arabic diacritics (tashkeel), superscript alef, and tatweel so the
    // slug is the bare consonant skeleton readers actually type/search.
    .replace(/[ً-ْٰـ]/g, '')
    // Any run of characters that isn't a Unicode letter or number becomes one
    // hyphen — collapses spaces, slashes, and punctuation uniformly.
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LEN)
    // A slice can leave a dangling hyphen if it cut mid-separator.
    .replace(/-+$/g, '');
}
