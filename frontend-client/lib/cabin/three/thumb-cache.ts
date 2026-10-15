"use client";

/**
 * The realistic-thumbnail cache, without three.js: cards read it on mount to
 * show an already rendered picture at once; lib/cabin/three/thumbnail fills it.
 * Memory first, then sessionStorage (so a reload in the same tab is instant).
 */
import type { CabinCatalog, CabinModel } from "@/lib/cabin/types";
import { thumbDesign, thumbKey } from "./thumb-design";

const STORAGE_PREFIX = "montra-thumb:";
const memory = new Map<string, string>();

export function modelThumbKey(model: CabinModel, catalog: CabinCatalog): string {
  return thumbKey(thumbDesign(model, catalog), catalog);
}

export function readThumb(key: string): string | null {
  const hit = memory.get(key);
  if (hit) return hit;
  try {
    const saved = window.sessionStorage.getItem(STORAGE_PREFIX + key);
    if (saved) memory.set(key, saved);
    return saved;
  } catch {
    return null;
  }
}

export function writeThumb(key: string, url: string): void {
  memory.set(key, url);
  try {
    window.sessionStorage.setItem(STORAGE_PREFIX + key, url);
  } catch {
    /* quota or blocked storage: the memory copy still serves this visit */
  }
}
