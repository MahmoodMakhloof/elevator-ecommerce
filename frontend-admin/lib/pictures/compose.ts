import { MARK_SHAFTS, MARK_WINGS, WORDMARK_PATH } from "@/components/brand/montra-glyphs";
import { contentBox, fitBox, hasBackground, inkOver, lightness } from "./geometry";

/**
 * Frames a cut-out product and stamps Montra's watermark, in the browser (the
 * server has no image library). The product is trimmed, centred and given the
 * same margin in every picture, so a row of products lines up.
 */

export const PICTURE_SIZE = 1200;
const MARGIN = 0.06;
/** The watermark: the horizontal logo across the middle, 47% of the width. */
const MARK_WIDTH = 0.47;
/** Horizontal lockup, mark height : wordmark height : gap = 120 : 50 : 44 (MontraLogo). */
const LOCKUP = { w: 551.5, h: 120, wordX: 169.9, wordY: 35 };
/** The ink is chosen per cell of this grid under the logo. */
const CELLS = { x: 30, y: 8 };

export interface ComposedPicture {
  /** With the watermark: what customers see. */
  file: File;
  /** Without it: kept privately, for a new watermark one day. */
  clean: File;
  /** The corners are still painted: the background was not (fully) removed. */
  backgroundLeft: boolean;
}

export class EmptyPictureError extends Error {}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no canvas");
  ctx.imageSmoothingQuality = "high";
  return [c, ctx];
}

async function load(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** WebP where the browser can write it (Safari writes PNG). */
async function toFile(c: HTMLCanvasElement, name: string): Promise<File> {
  const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/webp", 0.9));
  if (!blob) throw new Error("no picture");
  return new File([blob], `${name}.${blob.type === "image/webp" ? "webp" : "png"}`, { type: blob.type });
}

function stamp(ctx: CanvasRenderingContext2D): void {
  const w = Math.round(PICTURE_SIZE * MARK_WIDTH);
  const h = Math.round((w * LOCKUP.h) / LOCKUP.w);
  const x = Math.round((PICTURE_SIZE - w) / 2);
  const y = Math.round((PICTURE_SIZE - h) / 2);

  // How light each area under the logo is, over the white page behind the picture.
  const [small, sc] = canvas(CELLS.x, CELLS.y);
  sc.fillStyle = "white";
  sc.fillRect(0, 0, CELLS.x, CELLS.y);
  sc.drawImage(ctx.canvas, x, y, w, h, 0, 0, CELLS.x, CELLS.y);
  const [, areas] = canvas(w, h);
  areas.drawImage(small, 0, 0, w, h);
  const under = areas.getImageData(0, 0, w, h).data;

  const [logo, lc] = canvas(w, h);
  lc.scale(w / LOCKUP.w, h / LOCKUP.h);
  lc.save();
  lc.scale(LOCKUP.h / 387, LOCKUP.h / 387);
  lc.fill(new Path2D(MARK_WINGS));
  lc.fill(new Path2D(MARK_SHAFTS));
  lc.restore();
  lc.translate(LOCKUP.wordX, LOCKUP.wordY);
  lc.scale(0.5, 0.5);
  lc.fill(new Path2D(WORDMARK_PATH));

  const shape = lc.getImageData(0, 0, w, h);
  const d = shape.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const ink = inkOver(lightness(under[i], under[i + 1], under[i + 2]));
    [d[i], d[i + 1], d[i + 2]] = ink.rgb;
    d[i + 3] *= ink.alpha;
  }
  lc.putImageData(shape, 0, 0);
  ctx.drawImage(logo, x, y);
}

/** From the server's cut-out (a data URL) to the two files to save. */
export async function composePicture(cutout: string): Promise<ComposedPicture> {
  const img = await load(cutout);
  const [source, sctx] = canvas(img.naturalWidth, img.naturalHeight);
  sctx.drawImage(img, 0, 0);
  const pixels = sctx.getImageData(0, 0, source.width, source.height).data;
  const box = contentBox(pixels, source.width, source.height);
  if (!box) throw new EmptyPictureError();

  const [out, ctx] = canvas(PICTURE_SIZE, PICTURE_SIZE);
  const to = fitBox(box, PICTURE_SIZE, MARGIN);
  ctx.drawImage(source, box.x, box.y, box.w, box.h, to.x, to.y, to.w, to.h);
  const clean = await toFile(out, "clean");
  stamp(ctx);
  return { file: await toFile(out, "picture"), clean, backgroundLeft: hasBackground(pixels, source.width, source.height) };
}
