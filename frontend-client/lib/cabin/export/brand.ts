/**
 * The Montra mark on everything the cabin studio hands out.
 *
 * This module is the one place that owns the brand's wording, colours,
 * opacities and title-block geometry for every output: the 3D PNG
 * (Cabin3DView snapshot), the PDF spec sheet (SpecSheet + /studio/print),
 * the SVG and DXF drawings (./svg, ./dxf) and the badge on the studio canvas.
 * Change the credit line here and every output follows.
 *
 * Rule for all of them: the brand is clearly present but never sits on top
 * of the cabin, a dimension or a spec value — it is either behind the
 * content at a whisper of opacity, or in its own corner / title block.
 */
import {
  MARK_SHAFT_COLOR,
  MARK_SHAFTS,
  MARK_VIEWBOX,
  MARK_WING_COLOR,
  MARK_WINGS,
  WORDMARK_PATH,
  WORDMARK_VIEWBOX,
} from "@/components/brand/montra-glyphs";

export type BrandLocale = "ar" | "en";

export const BRAND_URL = "montralift.com";

const CREDIT: Record<BrandLocale, string> = {
  en: `Designed with Montra Studio · ${BRAND_URL}`,
  ar: `صُمّم باستوديو مونترا · ${BRAND_URL}`,
};

/** "Designed with Montra Studio · montralift.com", in the output's language. */
export function brandCredit(locale: BrandLocale): string {
  return CREDIT[locale] ?? CREDIT.en;
}

/** The studio's short name, for the on-canvas badge. */
export function brandStudioName(locale: BrandLocale): string {
  return locale === "ar" ? "استوديو مونترا" : "Montra Studio";
}

/** R12 DXF is ASCII-only, so the DXF title block has its own spelling (no "·"). */
export const DXF_BRAND = {
  layer: "MONTRA",
  /** ACI 8: the standard mid grey, so the block reads as sheet furniture, not geometry. */
  color: 8,
  title: "MONTRA CABIN STUDIO",
  url: BRAND_URL,
} as const;

/** Colours: the mark's own duotone, plus print inks that match the spec sheet. */
export const BRAND_COLORS = {
  wing: MARK_WING_COLOR,
  shaft: MARK_SHAFT_COLOR,
  ink: "#0b1220",
  inkMuted: "#3b4556",
  rule: "#d5dae2",
  /** Faint watermarks are the deep brand blue, so they read as "Montra", not as dirt. */
  watermark: MARK_SHAFT_COLOR,
} as const;

/** How loud each mark is. Tuned by eye on the real exports; keep them here. */
export const BRAND_OPACITY = {
  /** PNG corner lockup (logo + credit). */
  lockup: 0.72,
  /** PNG: the big MONTRA wordmark in the scene background, behind the cabin. */
  sceneWordmark: 0.055,
  /** SVG/PDF: the diagonal MONTRA behind the drawings. */
  drawingWatermark: 0.05,
} as const;

/** Glyph geometry, re-exported so exporters depend on this module only. */
export const BRAND_GLYPHS = {
  markViewBox: MARK_VIEWBOX,
  markWings: MARK_WINGS,
  markShafts: MARK_SHAFTS,
  wordmarkViewBox: WORDMARK_VIEWBOX,
  wordmark: WORDMARK_PATH,
} as const;

function viewBoxOf(vb: string): { x: number; y: number; w: number; h: number } {
  const [x, y, w, h] = vb.split(/\s+/).map(Number);
  return { x, y, w, h };
}
export const MARK_BOX = viewBoxOf(MARK_VIEWBOX);
export const WORDMARK_BOX = viewBoxOf(WORDMARK_VIEWBOX);

/** The diagonal of the drawing watermark, degrees (counter-clockwise, as read on paper). */
export const WATERMARK_ANGLE_DEG = 16;

/**
 * The title block under a drawing, in sheet millimetres (CAD y-up), shared by
 * the SVG and DXF writers so both put the brand in the same place.
 * `bounds` are the drawing's own extents; the block spans their full width
 * and sits `gap` below them.
 */
export function brandTitleBlock(bounds: { minX: number; minY: number; maxX: number; maxY: number }) {
  const titleSize = 90; // = the drawing's own title text (drawings.ts TITLE_TEXT_MM)
  const urlSize = 64;
  const gap = 170;
  const h = 300;
  const pad = 110;
  const x = bounds.minX;
  const w = Math.max(bounds.maxX - bounds.minX, 2400);
  const top = bounds.minY - gap;
  return { x, y: top - h, w, h, top, pad, titleSize, urlSize };
}
