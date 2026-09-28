/**
 * Browsing a large finish group: categories, a colour family per option, text
 * search over both languages and tags, and favourites. Pure, so it is tested
 * without a DOM.
 */
import { appearanceOf, MATERIAL_CATEGORIES, type MaterialCategory } from "./appearance";
import type { CabinOption } from "./types";

export const COLOR_FAMILIES = ["WHITE", "CREAM", "BEIGE", "GREY", "BLACK", "BROWN", "GOLD", "WARM", "COOL"] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

/** Swatch colours for the family chips (material colours, shown as data). */
export const COLOR_FAMILY_SWATCH: Record<ColorFamily, string> = {
  WHITE: "#f4f4f2",
  CREAM: "#ece2cc",
  BEIGE: "#cdb893",
  GREY: "#9a9da1",
  BLACK: "#1d1e20",
  BROWN: "#6e4a32",
  GOLD: "#d4af37",
  WARM: "#b76e5a",
  COOL: "#7fa3b0",
};

function hsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

/** The colour family a finish reads as, from its representative colour. */
export function colorFamily(hex: string): ColorFamily {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "GREY";
  const [h, s, l] = hsl(hex);
  if (l < 0.2) return "BLACK";
  const warm = h < 60 || h >= 330;
  if (s < 0.12) return l > 0.86 ? "WHITE" : "GREY";
  if (warm && h >= 38 && h < 60 && s > 0.45 && l > 0.35 && l < 0.75) return "GOLD";
  if (warm && l > 0.82) return "CREAM";
  if (warm && l > 0.58) return "BEIGE";
  if (warm && l <= 0.58 && h < 45) return l < 0.45 || s < 0.5 ? "BROWN" : "WARM";
  if (warm) return "WARM";
  if (h >= 60 && h < 170) return l > 0.8 ? "WHITE" : "COOL";
  return l > 0.85 ? "WHITE" : "COOL";
}

export interface MaterialFilter {
  category?: MaterialCategory | null;
  family?: ColorFamily | null;
  query?: string;
  favoritesOnly?: boolean;
  favorites?: ReadonlySet<string>;
}

/** Categories that actually occur in a group, in the canonical order. */
export function categoriesOf(options: CabinOption[]): MaterialCategory[] {
  const present = new Set(options.map((o) => appearanceOf(o).category).filter(Boolean));
  return MATERIAL_CATEGORIES.filter((c) => present.has(c));
}

/** Colour families that actually occur, in the canonical order. */
export function familiesOf(options: CabinOption[]): ColorFamily[] {
  const present = new Set(options.map((o) => colorFamily(appearanceOf(o).color)));
  return COLOR_FAMILIES.filter((f) => present.has(f));
}

/** Arabic search that ignores the letter forms people type interchangeably. */
function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[ً-ٰٟ]/g, "") // harakat
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .trim();
}

export function filterOptions(options: CabinOption[], f: MaterialFilter): CabinOption[] {
  const q = f.query ? fold(f.query) : "";
  return options.filter((o) => {
    const a = appearanceOf(o);
    if (f.category && a.category !== f.category) return false;
    if (f.family && colorFamily(a.color) !== f.family) return false;
    if (f.favoritesOnly && !f.favorites?.has(o.id)) return false;
    if (q) {
      const hay = fold([o.name, o.nameAr ?? "", o.code, ...(a.tags ?? [])].join(" "));
      if (!q.split(/\s+/).every((word) => hay.includes(word))) return false;
    }
    return true;
  });
}
