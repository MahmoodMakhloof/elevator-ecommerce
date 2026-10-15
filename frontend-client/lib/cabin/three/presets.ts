/**
 * Camera angles for photo mode and thumbnails, in model space (metres, floor
 * at y = 0, cabin centred, FRONT wall at z = +d/2). Pure.
 */
import type { Dimensions, DoorPlacement, WallId } from "@/lib/cabin/geometry";
import type { PhotoAngle } from "./render-math";
import { openingsOnWall } from "./spans";

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  /** Vertical field of view, degrees. */
  fov: number;
}

/** Each wall's frame (as Cabin3DView builds it): origin on the floor and its turn about y. */
export function wallFrameOf(wall: WallId, w: number, d: number): { origin: [number, number]; angle: number } {
  switch (wall) {
    case "FRONT":
      return { origin: [-w / 2, d / 2], angle: 0 };
    case "BACK":
      return { origin: [w / 2, -d / 2], angle: Math.PI };
    case "LEFT":
      return { origin: [-w / 2, -d / 2], angle: -Math.PI / 2 };
    case "RIGHT":
      return { origin: [w / 2, d / 2], angle: Math.PI / 2 };
  }
}

/** A point in a wall's frame (x along the wall, z out of the car) → model x/z. */
export function wallToModel(wall: WallId, w: number, d: number, x: number, z: number): [number, number] {
  const { origin, angle } = wallFrameOf(wall, w, d);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [origin[0] + x * c + z * s, origin[1] - x * s + z * c];
}

const WALL_ORDER: WallId[] = ["FRONT", "LEFT", "RIGHT", "BACK"];

/**
 * The pose for a named angle (null for "current", which keeps the view on screen):
 *  - inside: from the doorway at eye height, down the length of the car;
 *  - entrance: on the landing, framed by the first doorway, looking in;
 *  - corner: from a back corner across the car to the door wall.
 */
export function presetPose(angle: PhotoAngle, dims: Dimensions, doors: DoorPlacement[]): CameraPose | null {
  const w = dims.widthMm / 1000;
  const d = dims.depthMm / 1000;
  const h = dims.heightMm / 1000;
  switch (angle) {
    case "current":
      return null;
    case "inside":
      return {
        position: [-w * 0.08, Math.min(1.6, h - 0.2), d / 2 - 0.06],
        target: [w * 0.02, h * 0.42, -d / 2],
        fov: 76,
      };
    case "corner":
      return {
        position: [-w / 2 + 0.14, Math.min(h - 0.2, 1.75), -d / 2 + 0.14],
        target: [w * 0.3, h * 0.36, d / 2],
        fov: 78,
      };
    case "entrance": {
      const door = WALL_ORDER.map((wall) => openingsOnWall(wall, doors, dims)[0]).find(Boolean);
      if (!door) {
        // No doorway: a straight view of the front, from a step back.
        return { position: [0, 1.5, d / 2 + 2.2], target: [0, h * 0.45, 0], fov: 50 };
      }
      const wall = door.door.wall;
      const mid = (door.from + door.to) / 2;
      const [cx, cz] = wallToModel(wall, w, d, mid, 0);
      const [ox, oz] = wallToModel(wall, w, d, mid, 1);
      const out: [number, number] = [ox - cx, oz - cz];
      const depth = wall === "FRONT" || wall === "BACK" ? d : w;
      return {
        position: [cx + out[0] * 1.9, 1.5, cz + out[1] * 1.9],
        target: [cx - out[0] * depth, Math.min(1.15, h * 0.5), cz - out[1] * depth],
        fov: 52,
      };
    }
  }
}
