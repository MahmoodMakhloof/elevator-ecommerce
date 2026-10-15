import { describe, expect, it } from "vitest";
import {
  angleDelta,
  BODY_RADIUS_M,
  clampPitch,
  clampToCabin,
  dragLook,
  easeInOutCubic,
  entryPose,
  eyeHeight,
  inputFromKeys,
  lookDirection,
  orientationQuaternion,
  PITCH_LIMIT,
  quaternionYaw,
  stepWalk,
} from "./walk";

const car = { w: 1.1, d: 1.4, h: 2.3 };

describe("walk-in bounds", () => {
  it("keeps the eye a body radius inside every wall", () => {
    expect(clampToCabin(5, -5, car)).toEqual({ x: car.w / 2 - BODY_RADIUS_M, z: -(car.d / 2 - BODY_RADIUS_M) });
    expect(clampToCabin(0.1, 0.2, car)).toEqual({ x: 0.1, z: 0.2 });
  });

  it("stands on the centre line of a car narrower than a body", () => {
    expect(clampToCabin(0.3, 0.3, { w: 0.4, d: 0.4, h: 2 })).toEqual({ x: 0, z: 0 });
  });

  it("enters just inside the door wall at 1.6 m, facing the back wall", () => {
    const pose = entryPose(car);
    expect(pose.y).toBe(1.6);
    expect(pose.yaw).toBe(0);
    expect(pose.z).toBeGreaterThan(0);
    expect(pose.z).toBeLessThanOrEqual(car.d / 2 - BODY_RADIUS_M);
    expect(Math.abs(pose.x)).toBe(0);
  });

  it("lowers the eye under a low ceiling", () => {
    expect(eyeHeight({ w: 1, d: 1, h: 1.7 })).toBeCloseTo(1.55);
    expect(eyeHeight({ w: 1, d: 1, h: 2.5 })).toBe(1.6);
  });
});

describe("walking", () => {
  const start = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 };

  it("walks forward down -z at yaw 0 and stops at the back wall", () => {
    const one = stepWalk(start, { forward: 1, strafe: 0, turn: 0 }, 0.1, car, 1);
    expect(one.z).toBeCloseTo(-0.1);
    expect(one.x).toBeCloseTo(0);
    let pose = start;
    for (let i = 0; i < 100; i++) pose = stepWalk(pose, { forward: 1, strafe: 0, turn: 0 }, 0.1, car);
    expect(pose.z).toBeCloseTo(-(car.d / 2 - BODY_RADIUS_M));
  });

  it("walks relative to the facing direction", () => {
    const facingLeft = { ...start, yaw: Math.PI / 2 };
    const moved = stepWalk(facingLeft, { forward: 1, strafe: 0, turn: 0 }, 0.1, car, 1);
    expect(moved.x).toBeCloseTo(-0.1);
    expect(moved.z).toBeCloseTo(0);
    const strafed = stepWalk(start, { forward: 0, strafe: 1, turn: 0 }, 0.1, car, 1);
    expect(strafed.x).toBeCloseTo(0.1);
  });

  it("never covers more than a capped frame, and diagonals are not faster", () => {
    const stalled = stepWalk(start, { forward: 1, strafe: 0, turn: 0 }, 5, car, 1);
    expect(stalled.z).toBeCloseTo(-0.1);
    const diagonal = stepWalk(start, { forward: 1, strafe: 1, turn: 0 }, 0.1, car, 1);
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(0.1);
  });

  it("turns with the turn keys", () => {
    expect(stepWalk(start, { forward: 0, strafe: 0, turn: 1 }, 0.1, car).yaw).toBeGreaterThan(0);
  });

  it("maps keys by physical code (any layout)", () => {
    expect(inputFromKeys(new Set(["KeyW", "KeyD"]))).toEqual({ forward: 1, strafe: 1, turn: 0 });
    expect(inputFromKeys(new Set(["ArrowDown", "ArrowLeft"]))).toEqual({ forward: -1, strafe: 0, turn: 1 });
    expect(inputFromKeys(new Set(["KeyW", "KeyS"]))).toEqual({ forward: 0, strafe: 0, turn: 0 });
  });
});

describe("looking", () => {
  it("drags yaw/pitch and clamps the pitch", () => {
    const look = dragLook({ yaw: 0, pitch: 0 }, 100, -10000);
    expect(look.yaw).toBeLessThan(0);
    expect(look.pitch).toBe(PITCH_LIMIT);
    expect(clampPitch(-9)).toBe(-PITCH_LIMIT);
  });

  it("looks down -z at yaw 0 and left (-x) at +90°", () => {
    const ahead = lookDirection(0, 0);
    expect(ahead.z).toBeCloseTo(-1);
    expect(lookDirection(Math.PI / 2, 0).x).toBeCloseTo(-1);
  });

  it("eases from 0 to 1 symmetrically", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
    expect(easeInOutCubic(2)).toBe(1);
  });

  it("takes the short way round", () => {
    expect(angleDelta(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(angleDelta(-3, 3)).toBeCloseTo(6 - Math.PI * 2);
  });
});

describe("phone orientation", () => {
  const length = (q: number[]) => Math.hypot(...q);

  it("gives a unit quaternion", () => {
    expect(length(orientationQuaternion(30, 60, -10, 0))).toBeCloseTo(1);
  });

  it("an upright phone (beta 90°) looks at the horizon, its yaw following alpha", () => {
    const q = orientationQuaternion(0, 90, 0, 0);
    expect(quaternionYaw(q)).toBeCloseTo(0);
    expect(quaternionYaw(orientationQuaternion(90, 90, 0, 0))).toBeCloseTo(Math.PI / 2);
  });

  it("a yaw offset turns the view about the vertical only", () => {
    const base = orientationQuaternion(20, 90, 0, 0);
    const turned = orientationQuaternion(20, 90, 0, 0, 0.5);
    expect(angleDelta(quaternionYaw(base), quaternionYaw(turned))).toBeCloseTo(0.5);
  });
});
