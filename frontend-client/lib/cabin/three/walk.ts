/**
 * Walk-in mode maths: where a visitor may stand inside the car, how a key
 * press moves them, and how a phone's orientation turns into a camera
 * rotation. Pure numbers (no DOM, no three.js), so it is unit-tested in node.
 *
 * Model space (see Cabin3DView): metres, floor at y = 0, cabin centred on x/z,
 * the FRONT wall at z = +d/2. Yaw 0 looks down -z (from the door towards the
 * back wall); positive yaw turns left (counter-clockwise seen from above).
 */

export const EYE_HEIGHT_M = 1.6;
/** Half a person's shoulder width: how close the eye may get to a wall. */
export const BODY_RADIUS_M = 0.22;
/** Walking pace, metres per second. */
export const WALK_SPEED_M_S = 1.1;
/** Look-up/down limit, radians (about ±70°). */
export const PITCH_LIMIT = 1.22;

export interface CabinSize {
  /** Interior width (x), depth (z) and height (y), in metres. */
  w: number;
  d: number;
  h: number;
}

export interface WalkPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

/** Keys held right now, as a unit-free intent. */
export interface WalkInput {
  forward: number; // +1 forward, -1 back
  strafe: number; // +1 right, -1 left
  turn: number; // +1 turn left, -1 turn right
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Eye height for a car: 1.6 m, but never closer than 15 cm to a low ceiling. */
export function eyeHeight(size: CabinSize): number {
  return clamp(Math.min(EYE_HEIGHT_M, size.h - 0.15), 0.5, EYE_HEIGHT_M);
}

/**
 * Keeps a standing point inside the walls with `radius` to spare. In a car
 * narrower than a body the visitor stands on the centre line.
 */
export function clampToCabin(x: number, z: number, size: CabinSize, radius = BODY_RADIUS_M): { x: number; z: number } {
  const hx = Math.max(0, size.w / 2 - radius);
  const hz = Math.max(0, size.d / 2 - radius);
  return { x: clamp(x, -hx, hx), z: clamp(z, -hz, hz) };
}

/** Where a visitor first stands: just inside the door wall, centred, at eye height, facing the back wall. */
export function entryPose(size: CabinSize): WalkPose {
  const { x, z } = clampToCabin(0, size.d / 2 - 0.25, size);
  return { x, y: eyeHeight(size), z, yaw: 0, pitch: -0.24 };
}

/** The view direction for a yaw/pitch (unit vector). */
export function lookDirection(yaw: number, pitch: number): { x: number; y: number; z: number } {
  const c = Math.cos(pitch);
  return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c };
}

/** Pitch kept within the neck's range. */
export function clampPitch(pitch: number): number {
  return clamp(pitch, -PITCH_LIMIT, PITCH_LIMIT);
}

/**
 * One frame of walking: moves along the floor relative to where the visitor
 * faces (looking up or down never changes the pace), turns with the turn keys,
 * and stops at the walls. `dt` in seconds (capped, so a stalled tab never
 * teleports anyone through a wall).
 */
export function stepWalk(pose: WalkPose, input: WalkInput, dt: number, size: CabinSize, speed = WALK_SPEED_M_S): WalkPose {
  const t = clamp(dt, 0, 0.1);
  const yaw = pose.yaw + input.turn * 1.6 * t;
  let fx = input.forward;
  let sx = input.strafe;
  const len = Math.hypot(fx, sx);
  if (len > 1) {
    fx /= len;
    sx /= len;
  }
  // Forward is -z at yaw 0; right is +x at yaw 0.
  const dx = (-Math.sin(yaw) * fx + Math.cos(yaw) * sx) * speed * t;
  const dz = (-Math.cos(yaw) * fx - Math.sin(yaw) * sx) * speed * t;
  const { x, z } = clampToCabin(pose.x + dx, pose.z + dz, size);
  return { ...pose, x, z, yaw };
}

/** Pointer drag (pixels) → new yaw/pitch. `sensitivity` is radians per pixel. */
export function dragLook(pose: Pick<WalkPose, "yaw" | "pitch">, dx: number, dy: number, sensitivity = 0.0045) {
  return { yaw: pose.yaw - dx * sensitivity, pitch: clampPitch(pose.pitch - dy * sensitivity) };
}

/** Smooth start and stop for the enter/leave flight. */
export function easeInOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/** The shortest signed angle from `a` to `b` (radians), so a yaw never spins the long way round. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * A device's orientation (DeviceOrientationEvent alpha/beta/gamma, degrees,
 * plus the screen's rotation) as a camera quaternion [x, y, z, w] in a y-up
 * world — the W3C "device frame to world" mapping that three's old
 * DeviceOrientationControls used. `yawOffset` (radians) turns the result
 * about the vertical, so the view does not jump when motion look starts.
 */
export function orientationQuaternion(
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
  screenDeg: number,
  yawOffset = 0,
): [number, number, number, number] {
  const rad = Math.PI / 180;
  // Euler YXZ of (beta, alpha, -gamma).
  const ex = betaDeg * rad;
  const ey = alphaDeg * rad;
  const ez = -gammaDeg * rad;
  const c1 = Math.cos(ex / 2), c2 = Math.cos(ey / 2), c3 = Math.cos(ez / 2);
  const s1 = Math.sin(ex / 2), s2 = Math.sin(ey / 2), s3 = Math.sin(ez / 2);
  let q: [number, number, number, number] = [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 - s1 * s2 * c3,
    c1 * c2 * c3 + s1 * s2 * s3,
  ];
  // Camera looks out the back of the device, not out of its top: -90° about x.
  const h = Math.SQRT1_2;
  q = mul(q, [-h, 0, 0, h]);
  // Adjust for the screen's rotation: about z by -orient.
  const o = -screenDeg * rad;
  q = mul(q, [0, 0, Math.sin(o / 2), Math.cos(o / 2)]);
  if (yawOffset) q = mul([0, Math.sin(yawOffset / 2), 0, Math.cos(yawOffset / 2)], q);
  return q;
}

function mul(a: [number, number, number, number], b: [number, number, number, number]): [number, number, number, number] {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    ax * bw + aw * bx + ay * bz - az * by,
    ay * bw + aw * by + az * bx - ax * bz,
    az * bw + aw * bz + ax * by - ay * bx,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/** The yaw a quaternion faces (rotation about y of its -z axis), radians. */
export function quaternionYaw([x, y, z, w]: [number, number, number, number]): number {
  // Forward = q · (0,0,-1).
  const fx = -(2 * (x * z + w * y));
  const fz = -(1 - 2 * (x * x + y * y));
  return Math.atan2(-fx, -fz);
}

/** Which keys walk, and which way. Arrow keys follow the page direction for left/right only in turning, never in walking. */
export function inputFromKeys(keys: ReadonlySet<string>): WalkInput {
  const has = (...k: string[]) => k.some((key) => keys.has(key));
  return {
    forward: (has("KeyW", "ArrowUp") ? 1 : 0) - (has("KeyS", "ArrowDown") ? 1 : 0),
    strafe: (has("KeyD") ? 1 : 0) - (has("KeyA") ? 1 : 0),
    turn: (has("ArrowLeft", "KeyQ") ? 1 : 0) - (has("ArrowRight", "KeyE") ? 1 : 0),
  };
}

/** The keys walk-in mode listens to (by `KeyboardEvent.code`, so any keyboard layout — Arabic included — works). */
export const WALK_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
