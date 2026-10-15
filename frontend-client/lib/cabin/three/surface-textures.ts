"use client";

/**
 * Binds the generated normal + roughness maps (lib/cabin/materials-gen/surface)
 * to the studio's materials. The maps are computed in idle time, one per
 * slot, and cached by material + roughness, so the flat finish shows at once
 * and the relief arrives a moment later without ever blocking a drag.
 */
import * as THREE from "three";
import type { Generated, ProceduralSpec } from "@/lib/cabin/materials-gen";
import { specHash } from "@/lib/cabin/materials-gen";
import { imageSurfaceMaps, surfaceMaps, type SurfaceMaps } from "@/lib/cabin/materials-gen/surface";

interface Pair {
  normal: THREE.Texture;
  roughness: THREE.Texture;
  normalScale: number;
}

const pairs = new Map<string, Pair>();
/** Off on the lite (CPU rasteriser) path: relief adds shader variants that cost seconds there. */
let reliefEnabled = true;
export function setSurfaceRelief(on: boolean): void {
  reliefEnabled = on;
}
const pending = new Map<string, Array<(pair: Pair) => void>>();

function canvasOf(data: Uint8ClampedArray, n: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const image = ctx.createImageData(n, n);
    image.data.set(data);
    ctx.putImageData(image, 0, 0);
  }
  return canvas;
}

function texture(canvas: HTMLCanvasElement): THREE.Texture {
  const t = new THREE.CanvasTexture(canvas);
  // Data, not colour: no sRGB decode.
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function pairOf(maps: SurfaceMaps): Pair {
  return {
    normal: texture(canvasOf(maps.normal, maps.size)),
    roughness: texture(canvasOf(maps.roughness, maps.size)),
    normalScale: maps.normalScale,
  };
}

const idle: (cb: () => void) => void =
  typeof window !== "undefined" && "requestIdleCallback" in window
    ? (cb) =>
        (window as Window & { requestIdleCallback: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback(cb, {
          timeout: 400,
        })
    : (cb) => setTimeout(cb, 16);

/** One map pair per idle slot. */
const queue: Array<() => void> = [];
let pumping = false;
function pump() {
  if (pumping) return;
  pumping = true;
  idle(() => {
    pumping = false;
    queue.shift()?.();
    if (queue.length) pump();
  });
}

function whenPair(key: string, make: () => SurfaceMaps | null, onReady: (pair: Pair) => void) {
  const hit = pairs.get(key);
  if (hit) {
    onReady(hit);
    return;
  }
  const waiting = pending.get(key);
  if (waiting) {
    waiting.push(onReady);
    return;
  }
  pending.set(key, [onReady]);
  queue.push(() => {
    const callbacks = pending.get(key) ?? [];
    pending.delete(key);
    let maps: SurfaceMaps | null = null;
    try {
      maps = make();
    } catch {
      maps = null;
    }
    if (!maps) return;
    const pair = pairOf(maps);
    pairs.set(key, pair);
    callbacks.forEach((cb) => cb(pair));
  });
  pump();
}

function bind(material: THREE.MeshStandardMaterial, pair: Pair, onBound?: () => void) {
  material.normalMap = pair.normal;
  material.normalScale.set(pair.normalScale, pair.normalScale);
  // One packed texture (G roughness, B metalness factor 1), as glTF expects it.
  material.roughnessMap = pair.roughness;
  material.metalnessMap = pair.roughness;
  // The map holds absolute roughness.
  material.roughness = 1;
  material.needsUpdate = true;
  onBound?.();
}

/**
 * Adds relief to a material that just received a generated albedo. Call once
 * per material (and per x-ray clone); `roughness` is the roughness the
 * material was meant to have on average.
 */
export function decorateProcedural(
  material: THREE.MeshStandardMaterial,
  spec: ProceduralSpec,
  generated: Generated,
  roughness: number,
  onBound?: () => void,
): void {
  if (spec.family === "GLASS" || !reliefEnabled) return;
  const key = `${specHash(spec)}@${generated.size}:${roughness.toFixed(3)}`;
  whenPair(key, () => surfaceMaps(spec, generated, roughness), (pair) => bind(material, pair, onBound));
}

/** Relief for a photographic finish, read back from its decoded image. */
export function decoratePhoto(
  material: THREE.MeshStandardMaterial,
  map: THREE.Texture,
  finish: string,
  onBound?: () => void,
): void {
  if (!reliefEnabled) return;
  const image = map.image as CanvasImageSource & { width?: number; height?: number; src?: string };
  if (!image || !image.width) return;
  const roughness = material.roughness;
  const key = `photo:${image.src ?? map.uuid}:${finish}:${roughness.toFixed(3)}`;
  whenPair(
    key,
    () => {
      const n = 256;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = n;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(image, 0, 0, n, n);
      const data = ctx.getImageData(0, 0, n, n).data;
      return imageSurfaceMaps(data, n, finish, roughness);
    },
    (pair) => bind(material, pair, onBound),
  );
}

/** Frees the GPU copies (the canvases stay cached for the next mount). */
export function releaseSurfaceTextures(): void {
  pairs.forEach((p) => {
    p.normal.dispose();
    p.roughness.dispose();
  });
}
