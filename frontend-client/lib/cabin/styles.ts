import useSWR from "swr";
import { apiClient } from "@/lib/api/client";
import type { CabinStyle } from "./types";

/**
 * Mirrors `backend/src/cabin/cabin-styles.ts` (CABIN_STYLES) so the style
 * picker has something to render immediately, and still works offline. The
 * server list (`GET /cabin/styles`, via `useCabinStyles`) is authoritative —
 * this is only the fallback while that request is in flight or has failed.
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

const FALLBACK_STYLES: CabinStyle[] = Object.entries(STYLE_META).map(([code, meta]) => ({
  code,
  name: meta.en,
  nameAr: meta.ar,
  accent: meta.accent,
}));

/**
 * The studio's visual styles (MODERN, CLASSIC, LUXURY, …), from
 * `GET /cabin/styles` with `STYLE_META`'s offline fallback so the style
 * picker never has nothing to show.
 */
export function useCabinStyles(): { styles: CabinStyle[]; isLoading: boolean; error: unknown } {
  const { data, error, isLoading } = useSWR<CabinStyle[]>("cabin-styles", () => apiClient.getCabinStyles());
  return { styles: data ?? FALLBACK_STYLES, isLoading: isLoading && !data, error };
}
