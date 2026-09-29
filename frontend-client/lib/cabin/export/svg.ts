/**
 * Standalone SVG string writer for a cabin drawing `Sheet` (see ../drawings.ts).
 *
 * Used both for the SVG download and for the print page, so the output must
 * be self-contained: xmlns declared, a white background, no external
 * stylesheet or font dependency (font-family: sans-serif).
 *
 * Sheet coordinates are CAD convention (mm, y-up) and are NOT normalised to
 * (0,0) — see the Task 9 controller ruling. The viewBox is therefore always
 * computed from `sheetBounds(sheet)`, never from `0 0 sheet.width
 * sheet.height`, so content with negative x/y is never clipped.
 *
 * CAD is y-up; SVG is y-down. Every point is reflected through the sheet's
 * own vertical mid-line (`flipY(y) = minY + maxY - y`) so the picture reads
 * exactly as it would on paper (up stays up) while numerically sitting in
 * SVG's y-down space. Because this is a reflection about a horizontal line,
 * not a general mirror, a CCW arc sweep in CAD space stays a "sweep-flag 0"
 * (counter-clockwise) arc on screen, and a CCW text rotation becomes
 * `rotate(-deg)` in SVG's clockwise-positive convention.
 *
 * Branding (./brand owns the wording and look): by default a faint diagonal
 * MONTRA wordmark is painted behind the drawing and a title block (logo +
 * credit line) is added under it, growing the canvas rather than overlapping
 * the sheet. `brand: false` gives the bare drawing.
 */
import { sheetBounds, type Prim, type Sheet } from "../drawings";
import {
  BRAND_COLORS,
  BRAND_GLYPHS,
  BRAND_OPACITY,
  BRAND_URL,
  brandCredit,
  brandTitleBlock,
  MARK_BOX,
  WATERMARK_ANGLE_DEG,
  WORDMARK_BOX,
  type BrandLocale,
} from "./brand";

const DEFAULT_STROKE = "#000000";
/** Line weight in mm — a visually reasonable default at cabin-drawing scale. */
const STROKE_WIDTH_MM = 4;

function num(n: number): string {
  let v = Number.isFinite(n) ? n : 0;
  v = Math.round(v * 1000) / 1000;
  if (Object.is(v, -0)) v = 0;
  return String(v);
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** How the Montra brand goes on the drawing: `false` for the bare drawing. */
export type SvgBrand = false | { locale: BrandLocale; /** default true */ titleBlock?: boolean };

export interface SvgOptions {
  stroke?: string;
  /** Default: branded, English, with the title block. */
  brand?: SvgBrand;
}

export function toSvgString(sheet: Sheet, opts?: SvgOptions): string {
  const stroke = opts?.stroke ?? DEFAULT_STROKE;
  const brand = opts?.brand === undefined ? { locale: "en" as const } : opts.brand;
  const b = sheetBounds(sheet);
  const k = b.minY + b.maxY; // reflect through the sheet's vertical mid-line
  const flipY = (y: number) => k - y;

  // The title block sits under the drawing (CAD y-up), so the page grows
  // downwards on screen; a margin all round lets it read as a finished sheet.
  const block = brand && brand.titleBlock !== false ? brandTitleBlock(b) : null;
  const margin = block ? block.pad * 1.6 : 0;
  const content = block
    ? { minX: b.minX, maxX: Math.max(b.maxX, block.x + block.w), minY: block.y, maxY: b.maxY }
    : b;
  const vx = content.minX - margin;
  const vy = flipY(content.maxY) - margin;
  const width = content.maxX - content.minX + margin * 2;
  const height = content.maxY - content.minY + margin * 2;

  const parts: string[] = [];
  parts.push(`<rect x="${num(vx)}" y="${num(vy)}" width="${num(width)}" height="${num(height)}" fill="white"/>`);
  // Painted first, so every line and label of the drawing sits on top of it.
  if (brand) parts.push(watermarkSvg(b, flipY));

  for (const p of sheet.prims) {
    parts.push(primToSvg(p, stroke, flipY));
  }

  if (block && brand) parts.push(titleBlockSvg(block, flipY, brand.locale));

  const viewBox = `${num(vx)} ${num(vy)} ${num(width)} ${num(height)}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" ` +
    `width="100%" height="100%" preserveAspectRatio="xMidYMid meet" ` +
    `font-family="sans-serif">\n${parts.join("\n")}\n</svg>`
  );
}

/** A big diagonal MONTRA wordmark, centred on the drawing, at a whisper of opacity. */
function watermarkSvg(b: { minX: number; minY: number; maxX: number; maxY: number }, flipY: (y: number) => number): string {
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  const cx = b.minX + w / 2;
  const cy = flipY(b.minY + h / 2);
  // As wide as the drawing allows, but never taller than it once tilted.
  const scale = Math.min((w * 0.6) / WORDMARK_BOX.w, (h * 0.55) / WORDMARK_BOX.h);
  const tx = -(WORDMARK_BOX.x + WORDMARK_BOX.w / 2);
  const ty = -(WORDMARK_BOX.y + WORDMARK_BOX.h / 2);
  return (
    `<g data-montra="watermark" aria-hidden="true" opacity="${BRAND_OPACITY.drawingWatermark}" fill="${BRAND_COLORS.watermark}" ` +
    `transform="translate(${num(cx)} ${num(cy)}) rotate(${num(-WATERMARK_ANGLE_DEG)}) scale(${num(scale)}) translate(${num(tx)} ${num(ty)})">` +
    `<path d="${BRAND_GLYPHS.wordmark}"/></g>`
  );
}

/** Rule, logo lockup (start) and credit line (end) under the drawing. */
function titleBlockSvg(
  block: ReturnType<typeof brandTitleBlock>,
  flipY: (y: number) => number,
  locale: BrandLocale,
): string {
  const top = flipY(block.top); // screen y of the block's top edge
  const bottom = flipY(block.y);
  const mid = (top + bottom) / 2;
  const left = block.x;
  const right = block.x + block.w;

  // Lockup proportions follow <MontraLogo>: mark height : wordmark cap height : gap = 120 : 50 : 44.
  const markH = block.h * 0.56;
  const markScale = markH / MARK_BOX.h;
  const wordH = (markH * 50) / 120;
  const wordScale = wordH / 100; // the wordmark's cap height is 100 units of its viewBox
  const gap = (markH * 44) / 120;
  const markW = MARK_BOX.w * markScale;

  // The credit line in muted ink, its URL in full ink and bold so it reads as the address.
  const rtl = locale === "ar";
  const credit = brandCredit(locale);
  const at = credit.lastIndexOf(BRAND_URL);
  const lead = escapeXml(credit.slice(0, at));
  const url = `<tspan font-weight="700" fill="${BRAND_COLORS.ink}">${escapeXml(BRAND_URL)}</tspan>`;
  // Right-to-left, "start" is the right edge; left-to-right, "end" is.
  const align = rtl ? `direction="rtl" text-anchor="start"` : `text-anchor="end"`;
  const text =
    `<text x="${num(right)}" y="${num(mid + block.urlSize * 0.36)}" font-size="${block.urlSize}" ${align} fill="${BRAND_COLORS.inkMuted}">` +
    `${lead}${url}</text>`;

  return [
    `<g data-montra="title-block">`,
    `<line x1="${num(left)}" y1="${num(top)}" x2="${num(right)}" y2="${num(top)}" stroke="${BRAND_COLORS.rule}" stroke-width="${num(STROKE_WIDTH_MM * 1.5)}"/>`,
    `<g transform="translate(${num(left)} ${num(mid - markH / 2)}) scale(${num(markScale)})">` +
      `<path d="${BRAND_GLYPHS.markWings}" fill="${BRAND_COLORS.wing}"/>` +
      `<path d="${BRAND_GLYPHS.markShafts}" fill="${BRAND_COLORS.shaft}"/></g>`,
    `<g transform="translate(${num(left + markW + gap)} ${num(mid - wordH / 2)}) scale(${num(wordScale)})" fill="${BRAND_COLORS.ink}">` +
      `<path d="${BRAND_GLYPHS.wordmark}"/></g>`,
    text,
    `</g>`,
  ].join("\n");
}

function primToSvg(p: Prim, stroke: string, flipY: (y: number) => number): string {
  const sw = num(STROKE_WIDTH_MM);
  switch (p.t) {
    case "line": {
      const dash = p.dash ? ` stroke-dasharray="${num(STROKE_WIDTH_MM * 3)},${num(STROKE_WIDTH_MM * 2)}"` : "";
      return `<line x1="${num(p.x1)}" y1="${num(flipY(p.y1))}" x2="${num(p.x2)}" y2="${num(flipY(p.y2))}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
    }
    case "rect": {
      // Corners flip individually: the flipped rect's top-left is (x, flipY(y+h)).
      const y = flipY(p.y + p.h);
      const fill = p.fill ?? "none";
      return `<rect x="${num(p.x)}" y="${num(y)}" width="${num(p.w)}" height="${num(p.h)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
    }
    case "arc": {
      const rad = (deg: number) => (deg * Math.PI) / 180;
      const pt = (deg: number): [number, number] => [p.cx + p.r * Math.cos(rad(deg)), flipY(p.cy + p.r * Math.sin(rad(deg)))];
      const [x1, y1] = pt(p.a0);
      const [x2, y2] = pt(p.a1);
      const sweepDeg = ((((p.a1 - p.a0) % 360) + 360) % 360) || 360;
      const largeArc = sweepDeg > 180 ? 1 : 0;
      // CAD's CCW sweep maps to SVG sweep-flag 0 under this y-reflection (see header note).
      const sweepFlag = 0;
      return `<path d="M ${num(x1)} ${num(y1)} A ${num(p.r)} ${num(p.r)} 0 ${largeArc} ${sweepFlag} ${num(x2)} ${num(y2)}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`;
    }
    case "text": {
      const anchor = p.anchor ?? "start";
      const x = p.x;
      const y = flipY(p.y);
      const rotate = -(p.rotate ?? 0);
      const transform = rotate ? ` transform="rotate(${num(rotate)} ${num(x)} ${num(y)})"` : "";
      return `<text x="${num(x)}" y="${num(y)}" font-size="${num(p.size)}" text-anchor="${anchor}" fill="${stroke}"${transform}>${escapeXml(p.text)}</text>`;
    }
  }
}
