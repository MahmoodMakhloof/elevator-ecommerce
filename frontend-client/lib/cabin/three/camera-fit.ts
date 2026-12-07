/**
 * Camera framing for the studio's outside view: how far back the camera must
 * stand, and how far to lift or lower its aim, so the whole cabin shows inside
 * the part of the canvas that nothing floats over (the view tabs at the top,
 * the camera toolbar at the bottom), with a little air around it.
 *
 * The earlier fit wrapped the cabin in a sphere: safe, but in a 3/4 view a box
 * projects much smaller than its sphere, so the car looked small, and the
 * overlays were not counted, so its top and bottom hid under them on phones.
 * This fit projects the box's eight corners instead. Pure maths, no three.js,
 * so it is unit-tested (camera-fit.test.ts).
 */

export type Vec3 = readonly [number, number, number];

/** Canvas edges covered by overlays, in CSS px. */
export interface FrameInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const NO_INSETS: FrameInsets = { top: 0, bottom: 0, left: 0, right: 0 };

export interface FitInput {
  /** The box to show: its eight corners (or any points that must all be in view). */
  points: readonly Vec3[];
  /** Where the camera orbits around before the vertical correction. */
  target: Vec3;
  /** From the target towards the camera (need not be normalised). */
  direction: Vec3;
  /** Vertical field of view, degrees. */
  fovDeg: number;
  /** Canvas size in CSS px. */
  width: number;
  height: number;
  insets?: FrameInsets;
  /** Air around the box, as a share of the free area on each side (0.06 = 6%). */
  padding?: number;
}

export interface FitResult {
  distance: number;
  /** The orbit target after centring the box in the free area. */
  target: [number, number, number];
}

const sub = (a: Vec3, b: Vec3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): [number, number, number] => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: Vec3): [number, number, number] => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const addScaled = (a: Vec3, b: Vec3, s: number): [number, number, number] => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];

/** The eight corners of an axis-aligned box. */
export function boxCorners(min: Vec3, max: Vec3): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) out.push([x, y, z]);
  return out;
}

interface Extent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  behind: boolean;
}

/** Normalised device coordinates (-1…1) of every point, seen from `eye` with the given basis. */
function extent(points: readonly Vec3[], eye: Vec3, f: Vec3, r: Vec3, u: Vec3, tanV: number, tanH: number): Extent {
  const e: Extent = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, behind: false };
  for (const p of points) {
    const rel = sub(p, eye);
    const z = dot(rel, f);
    if (z <= 0.01) {
      e.behind = true;
      continue;
    }
    const x = dot(rel, r) / (z * tanH);
    const y = dot(rel, u) / (z * tanV);
    e.minX = Math.min(e.minX, x);
    e.maxX = Math.max(e.maxX, x);
    e.minY = Math.min(e.minY, y);
    e.maxY = Math.max(e.maxY, y);
  }
  return e;
}

/**
 * The camera distance and orbit target that fit `points` into the free part
 * of the canvas. The horizontal aim stays on the target (orbiting stays
 * centred); only the vertical aim moves, to centre the box between the
 * overlays.
 */
export function fitCamera(input: FitInput): FitResult {
  const { points, fovDeg, width, height } = input;
  const insets = input.insets ?? NO_INSETS;
  const padding = Math.min(Math.max(input.padding ?? 0.06, 0), 0.4);
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const tanV = Math.tan(((fovDeg / 2) * Math.PI) / 180);
  const tanH = tanV * (w / h);

  // The free rectangle in NDC, shrunk by the padding.
  const clampInset = (v: number, size: number) => Math.min(Math.max(v, 0), size * 0.4);
  const left = -1 + (2 * clampInset(insets.left, w)) / w;
  const right = 1 - (2 * clampInset(insets.right, w)) / w;
  const bottom = -1 + (2 * clampInset(insets.bottom, h)) / h;
  const top = 1 - (2 * clampInset(insets.top, h)) / h;
  const halfW = ((right - left) / 2) * (1 - padding);
  const halfH = ((top - bottom) / 2) * (1 - padding);
  const centreX = (left + right) / 2;
  const centreY = (bottom + top) / 2;

  const back = norm(input.direction);
  const f: Vec3 = [-back[0], -back[1], -back[2]];
  let r = cross(f, [0, 1, 0]);
  if (Math.hypot(r[0], r[1], r[2]) < 1e-6) r = [1, 0, 0];
  r = norm(r);
  const u = norm(cross(r, f));

  // Smallest distance that keeps every point in front of the camera.
  let radius = 0;
  for (const p of points) radius = Math.max(radius, Math.hypot(...sub(p, input.target)));
  if (!points.length || radius === 0) return { distance: 1, target: [...input.target] as [number, number, number] };

  let target: [number, number, number] = [...input.target] as [number, number, number];
  let distance = radius * 2;
  for (let pass = 0; pass < 3; pass++) {
    const fits = (dist: number) => {
      const eye = addScaled(target, back, dist);
      const e = extent(points, eye, f, r, u, tanV, tanH);
      if (e.behind) return false;
      // The box must fit around the free rectangle's centre once centred: compare spans.
      return (e.maxX - e.minX) / 2 <= halfW && (e.maxY - e.minY) / 2 <= halfH &&
        // Horizontally the aim does not move, so each side must fit on its own.
        e.maxX <= centreX + halfW + 1e-9 && e.minX >= centreX - halfW - 1e-9;
    };
    let lo = radius * 1.001;
    let hi = Math.max(lo * 2, radius * 4);
    for (let i = 0; i < 40 && !fits(hi); i++) hi *= 2;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    distance = hi;
    // Move the aim so the box's vertical middle lands on the free rectangle's middle.
    const eye = addScaled(target, back, distance);
    const e = extent(points, eye, f, r, u, tanV, tanH);
    const offset = (e.minY + e.maxY) / 2 - centreY;
    if (Math.abs(offset) < 1e-4) break;
    // At the target's depth one NDC unit is distance·tanV world units.
    target = addScaled(target, u, offset * distance * tanV);
  }
  return { distance, target };
}
