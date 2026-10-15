import * as THREE from "three";
import {
  floorAccentTiles,
  type CeilingLights,
  type CornerSpec,
  type FloorSpec,
} from "../layout-pro";
import { tileUvs, type ElementKit } from "./kit";

/* ---------------------------------------------------------------- ceiling */

/**
 * The chosen light layout on the ceiling's underside at height `y` (cabin
 * coordinates, metres): a grid of round spots, linear strips running front to
 * back or side to side, one centre light panel, or a perimeter ring.
 */
export function buildCeilingLights(kit: ElementKit, input: { w: number; d: number; y: number; lights: CeilingLights }): THREE.Group {
  const group = new THREE.Group();
  group.name = "v2-ceiling-lights";
  const { w, d, y, lights: l } = input;
  const glow = kit.glow;
  switch (l.layout) {
    case "SPOTS": {
      const radius = l.spotDiameterMm / 2000;
      const geometry = new THREE.CylinderGeometry(radius, radius, 0.012, 24);
      for (let c = 0; c < l.cols; c++)
        for (let r = 0; r < l.rows; r++) {
          const spot = new THREE.Mesh(c + r === 0 ? geometry : geometry.clone(), glow);
          spot.position.set(-w / 2 + (w / l.cols) * (c + 0.5), y, -d / 2 + (d / l.rows) * (r + 0.5));
          group.add(spot);
          // A thin trim ring so the spot reads as a downlight.
          const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.006, 0.004, 6, 24), kit.trim);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(spot.position.x, y - 0.004, spot.position.z);
          group.add(ring);
        }
      break;
    }
    case "LINEAR": {
      const alongDepth = l.direction === "ALONG_DEPTH";
      const across = alongDepth ? w : d;
      const length = (alongDepth ? d : w) * 0.82;
      for (let i = 0; i < l.count; i++) {
        const at = -across / 2 + (across / l.count) * (i + 0.5);
        if (alongDepth) kit.box(group, [0.04, 0.012, length], [at, y, 0], glow);
        else kit.box(group, [length, 0.012, 0.04], [0, y, at], glow);
      }
      break;
    }
    case "CENTRE_PANEL":
      kit.box(group, [w * 0.55, 0.012, d * 0.55], [0, y, 0], glow);
      for (const s of [-1, 1]) {
        kit.box(group, [w * 0.55 + 0.03, 0.016, 0.015], [0, y - 0.002, (s * (d * 0.55 + 0.015)) / 2], kit.trim);
        kit.box(group, [0.015, 0.016, d * 0.55 + 0.03], [(s * (w * 0.55 + 0.015)) / 2, y - 0.002, 0], kit.trim);
      }
      break;
    case "PERIMETER":
      for (const s of [-1, 1]) {
        kit.box(group, [w * 0.86, 0.012, 0.03], [0, y, s * d * 0.43], glow);
        kit.box(group, [0.03, 0.012, d * 0.86], [s * w * 0.43, y, 0], glow);
      }
      break;
  }
  return group;
}

/** A perimeter frame band round the ceiling's underside at height `y`. */
export function buildCeilingFrame(kit: ElementKit, input: { w: number; d: number; y: number; material: THREE.MeshStandardMaterial }): THREE.Group {
  const group = new THREE.Group();
  group.name = "v2-ceiling-frame";
  const { w, d, y, material } = input;
  const band = Math.min(0.08, Math.min(w, d) * 0.08);
  for (const s of [-1, 1]) {
    kit.box(group, [w, 0.014, band], [0, y, s * (d / 2 - band / 2)], material);
    kit.box(group, [band, 0.014, d - 2 * band], [s * (w / 2 - band / 2), y, 0], material);
  }
  return group;
}

/** Lowers everything in the ceiling group from child `fromIndex` on by `dropM` (a suspended ceiling). */
export function dropCeiling(ceiling: THREE.Group, fromIndex: number, dropM: number): void {
  if (dropM <= 0) return;
  ceiling.children.forEach((child, i) => {
    if (i >= fromIndex) child.position.y -= dropM;
  });
}

/* ------------------------------------------------------------------ floor */

/**
 * The floor's inlay over the main finish: a border band in the border finish
 * and the pattern's accent tiles (checker, 45° diamonds or a runner) inside
 * it. Cabin coordinates: floor at y = 0, front at +z.
 */
export function buildFloorInlay(
  kit: ElementKit,
  input: { widthMm: number; depthMm: number; spec: FloorSpec; accent: THREE.MeshStandardMaterial },
): THREE.Group {
  const group = new THREE.Group();
  group.name = "v2-floor-inlay";
  const { spec, accent } = input;
  const w = input.widthMm / 1000,
    d = input.depthMm / 1000;
  const b = spec.borderMm / 1000;
  const y = 0.0105;
  if (b > 0.002) {
    for (const s of [-1, 1]) {
      kit.box(group, [w, 0.002, b], [0, y, s * (d / 2 - b / 2)], accent);
      kit.box(group, [b, 0.002, d - 2 * b], [s * (w / 2 - b / 2), y, 0], accent);
    }
  }
  const tiles = floorAccentTiles(spec.pattern, { widthMm: input.widthMm, depthMm: input.depthMm }, spec.borderMm);
  if (tiles.length) {
    // Plan mm (origin inside front-left, y to the back) → a shape in (x, −z), laid flat.
    const shapes = tiles.map((poly) => new THREE.Shape(poly.map(([x, yy]) => new THREE.Vector2(-w / 2 + x / 1000, yy / 1000 - d / 2))));
    const geometry = tileUvs(new THREE.ShapeGeometry(shapes), (accent.userData.tileM as number | undefined) ?? 0.9);
    const mesh = new THREE.Mesh(geometry, accent);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y + 0.0008;
    group.add(mesh);
  }
  return group;
}

/* ---------------------------------------------------------------- corners */

/**
 * Trims on the four vertical inside corners, skirting to ceiling: a quarter
 * round, or a steel angle (two flanges). Cabin coordinates. Returns the trims
 * of the front corners and of the back corners apart, so each can hang on its
 * wall (and move with it in the exploded view).
 */
export function buildCorners(
  kit: ElementKit,
  input: { w: number; d: number; h: number; skirt: number; spec: CornerSpec },
): { front: THREE.Group; back: THREE.Group } {
  const front = new THREE.Group();
  const back = new THREE.Group();
  front.name = back.name = "v2-corners";
  const { w, d, h, skirt, spec } = input;
  if (spec.profile === "SQUARE") return { front, back };
  const mat = spec.optionId && kit.option(spec.optionId) ? kit.finish(kit.option(spec.optionId), { roughness: 0.3 }) : kit.trim;
  const height = h - skirt;
  const cy = skirt + height / 2;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const parent = sz > 0 ? front : back;
      const x = (sx * w) / 2,
        z = (sz * d) / 2;
      if (spec.profile === "ROUNDED_TRIM") {
        const r = 0.03;
        // Cylinder points sit at (r·sinθ, ·, r·cosθ): face the quarter into the car.
        const base = Math.atan2(-sx, -sz);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, height, 12, 1, false, base - Math.PI / 4, Math.PI / 2), mat);
        mesh.position.set(x, cy, z);
        parent.add(mesh);
        kit.fixture(mesh, mat);
      } else {
        const flange = 0.035,
          t = 0.003;
        kit.fixture(kit.box(parent, [flange, height, t], [x - (sx * flange) / 2, cy, z - (sz * t) / 2], mat), mat);
        kit.fixture(kit.box(parent, [t, height, flange], [x - (sx * t) / 2, cy, z - (sz * flange) / 2], mat), mat);
      }
    }
  return { front, back };
}
