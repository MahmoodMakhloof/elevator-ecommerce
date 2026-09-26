import type { CabinOption } from "./types";
import { appearanceOf, hasAppearanceSpecs } from "./appearance";

/**
 * Derive a visual fill for a cabin material/floor/door option.
 * Manufacturers may upload a swatch image; until then we map by keyword to a
 * sensible colour so the 2D preview is meaningful. Never a hardcoded design
 * token — these are illustrative material colours, not UI chrome.
 *
 * Task 6: when the option carries data-driven appearance specs
 * (`specs.colorHex/finish/…`, see `appearance.ts`), that colour wins over the
 * keyword guess below.
 */
interface Swatchable {
  name?: string | null;
  nameAr?: string | null;
  swatchImage?: string | null;
  code?: string | null;
  specs?: CabinOption["specs"];
}

const KEYWORDS: Array<{ test: RegExp; color: string }> = [
  { test: /walnut|جوز/i, color: '#5b3a21' },
  { test: /oak|wood|خشب|سنديان/i, color: '#9b6a3f' },
  { test: /mirror|مرآة/i, color: '#cfd6dd' },
  { test: /stainless|steel|ستانلس|معدن/i, color: '#b7bdc4' },
  { test: /led|light|إضاءة/i, color: '#eef2f6' },
  { test: /black|galaxy|أسود/i, color: '#2b2f36' },
  { test: /carrara|white|أبيض/i, color: '#eef0f2' },
  { test: /beige|بيج/i, color: '#e3d6bf' },
  { test: /granite|جرانيت/i, color: '#8a8f97' },
  { test: /marble|رخام/i, color: '#e8e9eb' },
  { test: /glass|زجاج/i, color: '#bcd4dd' },
];

/** A representative solid colour for an option (used as SVG fill). */
export function swatchColor(opt: Swatchable | null | undefined): string {
  if (!opt) return '#d4d8dd';
  if (hasAppearanceSpecs(opt.specs as Record<string, unknown> | null | undefined)) {
    return appearanceOf({
      id: '',
      groupId: '',
      code: opt.code ?? '',
      name: opt.name ?? '',
      sortOrder: 0,
      specs: opt.specs,
    }).color;
  }
  const hay = `${opt.name ?? ''} ${opt.nameAr ?? ''}`;
  for (const { test, color } of KEYWORDS) {
    if (test.test(hay)) return color;
  }
  // Deterministic fallback from the name
  let hash = 0;
  for (let i = 0; i < hay.length; i++) hash = (hash * 31 + hay.charCodeAt(i)) % 360;
  return `hsl(${hash}, 18%, 62%)`;
}
