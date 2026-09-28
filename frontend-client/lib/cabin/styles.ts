import useSWR from "swr";
import { apiClient } from "@/lib/api/client";
import { STYLE_META } from "./style-meta";
import type { CabinStyle } from "./types";

/**
 * The server list (`GET /cabin/styles`, via `useCabinStyles`) is
 * authoritative; `STYLE_META` (see `style-meta.ts`) is only the fallback
 * while that request is in flight or has failed, so the style picker has
 * something to render immediately, and still works offline.
 */
export { STYLE_META };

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
