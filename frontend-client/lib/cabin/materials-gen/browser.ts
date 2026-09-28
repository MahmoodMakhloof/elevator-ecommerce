"use client";

/**
 * Browser side of the procedural materials: turns generated pixel buffers into
 * canvases (for three.js textures) and data URLs (for swatches), cached by
 * spec, and spreads the work over idle time so opening a panel with forty
 * swatches never freezes the page.
 */
import { useEffect, useState } from "react";
import { ceilingPatternById } from "../ceiling-patterns";
import { generate, specHash, type Generated, type ProceduralSpec } from "./index";

const canvases = new Map<string, { canvas: HTMLCanvasElement; generated: Generated }>();
const urls = new Map<string, string>();

function key(spec: ProceduralSpec, size: number) {
  return `${specHash(spec)}@${size}`;
}

/** The generated material painted on a canvas (cached). Browser only. */
export function proceduralCanvas(spec: ProceduralSpec, size: number): { canvas: HTMLCanvasElement; generated: Generated } {
  const k = key(spec, size);
  const hit = canvases.get(k);
  if (hit) return hit;
  const generated = generate(spec, size);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = generated.size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const image = ctx.createImageData(generated.size, generated.size);
    image.data.set(generated.albedo);
    ctx.putImageData(image, 0, 0);
  }
  const entry = { canvas, generated };
  canvases.set(k, entry);
  return entry;
}

/** A small data URL of the material for swatches (cached). Browser only. */
export function proceduralSwatchUrl(spec: ProceduralSpec, size = 128): string {
  const k = key(spec, size);
  const hit = urls.get(k);
  if (hit) return hit;
  const url = proceduralCanvas(spec, size).canvas.toDataURL("image/png");
  urls.set(k, url);
  return url;
}

export function isProceduralReady(spec: ProceduralSpec, size: number): boolean {
  return canvases.has(key(spec, size));
}

type Job = () => void;
const queue: Job[] = [];
let pumping = false;

const idle: (cb: () => void) => void =
  typeof window !== "undefined" && "requestIdleCallback" in window
    ? (cb) => (window as Window & { requestIdleCallback: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback(cb, { timeout: 120 })
    : (cb) => setTimeout(cb, 0);

function pump() {
  if (pumping) return;
  pumping = true;
  idle(() => {
    // One texture per idle slot keeps each task short.
    const job = queue.shift();
    pumping = false;
    job?.();
    if (queue.length) pump();
  });
}

/**
 * Generate in the background and call back once ready. Resolves immediately
 * (synchronously) when the material is already cached.
 */
export function whenProceduralReady(
  spec: ProceduralSpec,
  size: number,
  onReady: (entry: { canvas: HTMLCanvasElement; generated: Generated }) => void,
): void {
  if (isProceduralReady(spec, size)) {
    onReady(proceduralCanvas(spec, size));
    return;
  }
  queue.push(() => onReady(proceduralCanvas(spec, size)));
  pump();
}

/** A swatch URL that fills in after an idle slot; null until then. */
export function useProceduralSwatch(spec: ProceduralSpec | undefined, size = 128): string | null {
  const k = spec ? key(spec, size) : "";
  const [url, setUrl] = useState<string | null>(() => (k && urls.get(k)) || null);
  useEffect(() => {
    if (!spec) {
      setUrl(null);
      return;
    }
    const cached = urls.get(key(spec, size));
    if (cached) {
      setUrl(cached);
      return;
    }
    let live = true;
    whenProceduralReady(spec, size, () => {
      if (live) setUrl(proceduralSwatchUrl(spec, size));
    });
    return () => {
      live = false;
    };
    // The key captures everything about the spec that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return url;
}

/**
 * An alpha mask for a perforated ceiling panel: white where the metal is,
 * black where it is cut away. Drawn with Path2D, so browser only.
 */
export function ceilingMaskCanvas(id: string, size = 512): HTMLCanvasElement | null {
  const pattern = ceilingPatternById(id);
  if (!pattern) return null;
  const k = `mask:${id}@${size}`;
  const hit = canvases.get(k);
  if (hit) return hit.canvas;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  ctx.save();
  ctx.scale(size, size);
  ctx.fillStyle = "#000";
  ctx.fill(new Path2D(pattern.path()), "evenodd");
  ctx.restore();
  canvases.set(k, { canvas, generated: { size, albedo: new Uint8ClampedArray(0), roughness: 0, metalness: 0 } });
  return canvas;
}
