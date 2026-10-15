import * as THREE from "three";
import type { CabinOption } from "../types";

/**
 * What the design-control v2 builders (lib/cabin/elements/*) borrow from the
 * studio's cabin builder (components/cabin/Cabin3DView.tsx): its cached
 * materials, its world-UV boxes and its x-ray tagging. Builders only ever
 * return three.js Groups; the view decides where they hang.
 *
 * Wall frame convention (as in the view): x runs along the wall from 0 to its
 * interior length (metres), y is up from the floor, z points out of the
 * cabin; the wall's inside face is z = 0, so anything inside the car has z < 0.
 */
export interface ElementKit {
  /** A box with world-unit UVs added to `parent` at `position` (its centre). */
  box: (
    parent: THREE.Object3D,
    size: [number, number, number],
    position: [number, number, number],
    material: THREE.Material,
    userData?: Record<string, unknown>,
  ) => THREE.Mesh;
  /** The (cached) material of a catalog option; `tweak` overrides its look. */
  finish: (option: CabinOption | undefined, tweak?: Partial<THREE.MeshStandardMaterialParameters>) => THREE.MeshStandardMaterial;
  /** A plain cached material by key. */
  plain: (key: string, params: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  /** Tags a mesh for the x-ray pass (solid / faded twin); returns it. */
  fixture: (mesh: THREE.Mesh, material: THREE.MeshStandardMaterial, opacity?: number) => THREE.Mesh;
  /** Any catalog option by id (any group), or undefined. */
  option: (id: string | null | undefined) => CabinOption | undefined;
  /** Brushed steel trim. */
  trim: THREE.MeshStandardMaterial;
  /** The lit-panel glow in the current light colour. */
  glow: THREE.MeshStandardMaterial;
}

/** A span along a wall in plan convention (mm from the start corner) → the wall frame (m). */
export function toFrame(fromMm: number, widthMm: number, lengthM: number, flip: boolean): { from: number; width: number } {
  const start = fromMm / 1000;
  const width = widthMm / 1000;
  return { from: flip ? lengthM - start - width : start, width };
}

/** [from, to] minus the holes (all in one unit), in order. */
export function cutSpans(from: number, to: number, holes: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let cursor = from;
  for (const [s, e] of [...holes].sort((a, b) => a[0] - b[0])) {
    if (s > cursor) out.push([cursor, Math.min(s, to)]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < to) out.push([cursor, to]);
  return out.filter(([a, b]) => b - a > 0.002);
}

/** Tags every mesh under `root` with `userData` (picking keys). */
export function tagAll(root: THREE.Object3D, userData: Record<string, unknown>): void {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) Object.assign(o.userData, userData);
  });
}

/** Scale a geometry's UVs so a texture repeats every `tileM` metres (shape UVs are in metres). */
export function tileUvs(geometry: THREE.BufferGeometry, tileM: number): THREE.BufferGeometry {
  const uv = geometry.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv || tileM <= 0) return geometry;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tileM, uv.getY(i) / tileM);
  uv.needsUpdate = true;
  return geometry;
}
