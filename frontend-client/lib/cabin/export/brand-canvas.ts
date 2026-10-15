/**
 * The Montra brand on a 3D snapshot (PNG export and the spec sheet's picture).
 *
 * The 3D view renders the cabin on a transparent backdrop; this composes the
 * final image in three layers, back to front:
 *   1. the studio's flat background colour,
 *   2. a very faint, large MONTRA wordmark — behind the cabin, never over it,
 *      so cropping the corner off still leaves the brand in the picture,
 *   3. the render itself, then a logo + credit lockup in the bottom corner.
 *
 * Browser-only (canvas); wording, colours and opacities come from ./brand.
 */
import {
  BRAND_COLORS,
  BRAND_GLYPHS,
  BRAND_OPACITY,
  brandCredit,
  MARK_BOX,
  WORDMARK_BOX,
  type BrandLocale,
} from "./brand";

export interface BrandSnapshotOptions {
  /** CSS colour of the flat backdrop. */
  background: string;
  locale: BrandLocale;
  /** The page's font stack, so the credit line matches the site (and shapes Arabic). */
  fontFamily?: string;
}

/** The finished, branded PNG data URL of a transparent-backdrop render. */
export function brandedSnapshot(render: HTMLCanvasElement, opts: BrandSnapshotOptions): string | null {
  return brandedCanvas(render, opts)?.toDataURL("image/png") ?? null;
}

/** The branded composite as a canvas (photo mode encodes large ones with toBlob). */
export function brandedCanvas(render: HTMLCanvasElement, opts: BrandSnapshotOptions): HTMLCanvasElement | null {
  const width = render.width;
  const height = render.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = opts.background;
  ctx.fillRect(0, 0, width, height);
  drawSceneWordmark(ctx, width, height);
  ctx.drawImage(render, 0, 0);
  drawCornerLockup(ctx, width, height, opts);
  return canvas;
}

/** MONTRA across the backdrop, centred a little above the middle like a wall sign behind the car. */
function drawSceneWordmark(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const scale = Math.min((width * 0.8) / WORDMARK_BOX.w, (height * 0.3) / WORDMARK_BOX.h);
  ctx.save();
  ctx.globalAlpha = BRAND_OPACITY.sceneWordmark;
  ctx.fillStyle = BRAND_COLORS.watermark;
  ctx.translate(width / 2, height * 0.42);
  ctx.scale(scale, scale);
  ctx.translate(-(WORDMARK_BOX.x + WORDMARK_BOX.w / 2), -(WORDMARK_BOX.y + WORDMARK_BOX.h / 2));
  ctx.fill(new Path2D(BRAND_GLYPHS.wordmark));
  ctx.restore();
}

/**
 * The duotone mark beside a two-line column — the MONTRA wordmark over the
 * credit line — the same lockup as <MontraLogo descriptor>. It sits in the
 * reading end corner: bottom-right with the mark first on the left for LTR,
 * mirrored to bottom-left with the mark on the right for Arabic.
 */
function drawCornerLockup(ctx: CanvasRenderingContext2D, width: number, height: number, opts: BrandSnapshotOptions) {
  const unit = Math.max(width, height * 1.6) / 1920; // 1 at the 1920 × 1200 export
  const margin = 40 * unit;
  const markH = 58 * unit;
  const wordH = 20 * unit; // wordmark cap height
  const textSize = 17 * unit;
  const gap = 18 * unit;
  const lineGap = 12 * unit;

  const credit = brandCredit(opts.locale);
  ctx.save();
  ctx.font = `500 ${textSize}px ${opts.fontFamily || "system-ui, sans-serif"}`;
  const rtl = opts.locale === "ar";
  if ("direction" in ctx) ctx.direction = rtl ? "rtl" : "ltr";
  const textW = ctx.measureText(credit).width;
  const wordW = (WORDMARK_BOX.w / 100) * wordH;
  const markW = (MARK_BOX.w / MARK_BOX.h) * markH;
  const columnW = Math.max(textW, wordW);

  const bottom = height - margin;
  const top = bottom - markH;
  // LTR: [mark][column] flush right. RTL: [column][mark] flush left.
  const colX = rtl ? margin : width - margin - columnW;
  const markX = rtl ? colX + columnW + gap : colX - gap - markW;
  // The column's start edge: its left in LTR, its right in RTL.
  const colStart = rtl ? colX + columnW : colX;

  ctx.globalAlpha = BRAND_OPACITY.lockup;

  // Mark (duotone).
  ctx.save();
  ctx.translate(markX, top);
  ctx.scale(markH / MARK_BOX.h, markH / MARK_BOX.h);
  ctx.fillStyle = BRAND_COLORS.wing;
  ctx.fill(new Path2D(BRAND_GLYPHS.markWings));
  ctx.fillStyle = BRAND_COLORS.shaft;
  ctx.fill(new Path2D(BRAND_GLYPHS.markShafts));
  ctx.restore();

  // Wordmark, top of the column, its cap line level with the mark's top third.
  const wordTop = top + (markH - wordH - lineGap - textSize) / 2;
  ctx.save();
  ctx.translate(rtl ? colStart - wordW : colStart, wordTop);
  ctx.scale(wordH / 100, wordH / 100);
  ctx.fillStyle = BRAND_COLORS.ink;
  ctx.fill(new Path2D(BRAND_GLYPHS.wordmark));
  ctx.restore();

  // Credit line under it, starting where the wordmark starts. `direction`
  // (set above) only orders the mixed Arabic/Latin runs; the anchor uses the
  // physical "left"/"right" rather than "start", because "start" follows
  // `direction` and older engines without ctx.direction would read it as left.
  ctx.fillStyle = BRAND_COLORS.inkMuted;
  ctx.textBaseline = "top";
  ctx.textAlign = rtl ? "right" : "left";
  ctx.fillText(credit, colStart, wordTop + wordH + lineGap);
  ctx.restore();
}
