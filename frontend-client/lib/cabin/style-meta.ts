/**
 * Mirrors `backend/src/cabin/cabin-styles.ts` (CABIN_STYLES): the studio's
 * visual styles with their bilingual names and accent colour. A plain module
 * (no SWR, no API client) so light surfaces such as the home page's studio
 * section can name the styles without pulling in the studio's data layer.
 */
export const STYLE_META: Record<string, { ar: string; en: string; accent: string }> = {
  MODERN: { en: "Modern", ar: "عصري", accent: "#3b4a6b" },
  CLASSIC: { en: "Classic", ar: "كلاسيكي", accent: "#7a5a3a" },
  LUXURY: { en: "Luxury", ar: "فاخر", accent: "#b08d3c" },
  MINIMAL: { en: "Minimal", ar: "بسيط", accent: "#9aa0a6" },
  NATURE: { en: "Nature", ar: "طبيعي", accent: "#6d7f4e" },
  HEALTHCARE: { en: "Healthcare", ar: "رعاية صحية", accent: "#4f8a8b" },
  INDUSTRIAL: { en: "Industrial", ar: "صناعي", accent: "#5a5f66" },
};
