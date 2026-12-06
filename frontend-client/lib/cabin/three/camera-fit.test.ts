import { describe, expect, it } from "vitest";
import { boxCorners, fitCamera, type Vec3 } from "./camera-fit";

/** NDC of a point for a camera at `eye` looking at `target` (same maths as three's PerspectiveCamera). */
function project(p: Vec3, eye: Vec3, target: Vec3, fovDeg: number, aspect: number): [number, number] {
  const f = norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const rel: Vec3 = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  const z = dot(rel, f);
  const tanV = Math.tan((fovDeg * Math.PI) / 360);
  return [dot(rel, r) / (z * tanV * aspect), dot(rel, u) / (z * tanV)];
}
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

const cabin = boxCorners([-0.75, 0, -0.7], [0.75, 2.3, 0.7]);
const dir: Vec3 = [-0.45, 0.32, 1];

function ndcAfterFit(width: number, height: number, insets = { top: 0, bottom: 0, left: 0, right: 0 }) {
  const fit = fitCamera({ points: cabin, target: [0, 1.15, 0], direction: dir, fovDeg: 38, width, height, insets, padding: 0.06 });
  const back = norm(dir);
  const eye: Vec3 = [fit.target[0] + back[0] * fit.distance, fit.target[1] + back[1] * fit.distance, fit.target[2] + back[2] * fit.distance];
  return { fit, pts: cabin.map((p) => project(p, eye, fit.target, 38, width / height)) };
}

describe("fitCamera", () => {
  it("keeps every corner inside the free area of a phone canvas, between the overlays", () => {
    const insets = { top: 56, bottom: 64, left: 12, right: 12 };
    const { pts } = ndcAfterFit(390, 330, insets);
    const top = 1 - (2 * 56) / 330;
    const bottom = -1 + (2 * 64) / 330;
    for (const [x, y] of pts) {
      expect(y).toBeLessThanOrEqual(top + 1e-6);
      expect(y).toBeGreaterThanOrEqual(bottom - 1e-6);
      expect(Math.abs(x)).toBeLessThanOrEqual(1 - (2 * 12) / 390 + 1e-6);
    }
    // Centred vertically between the overlays, and filling most of that height (not tiny).
    const ys = pts.map((p) => p[1]);
    const mid = (Math.max(...ys) + Math.min(...ys)) / 2;
    expect(Math.abs(mid - (top + bottom) / 2)).toBeLessThan(0.02);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan((top - bottom) * 0.85);
  });

  it("is closer than the old bounding-sphere fit (the car reads larger)", () => {
    const { fit } = ndcAfterFit(390, 330);
    const radius = 0.5 * Math.hypot(1.5 + 0.2, 2.3, 1.4 + 0.2);
    const vertical = (19 * Math.PI) / 180;
    const horizontal = Math.atan(Math.tan(vertical) * (390 / 330));
    const sphere = (radius / Math.sin(Math.min(vertical, horizontal))) * 1.08;
    expect(fit.distance).toBeLessThan(sphere);
  });

  it("steps back for a narrower canvas", () => {
    expect(ndcAfterFit(300, 600).fit.distance).toBeGreaterThan(ndcAfterFit(600, 600).fit.distance);
  });

  it("survives degenerate input", () => {
    const r = fitCamera({ points: [], target: [0, 0, 0], direction: [0, 1, 0], fovDeg: 40, width: 0, height: 0 });
    expect(r.distance).toBe(1);
    const up = fitCamera({ points: cabin, target: [0, 1, 0], direction: [0, 1, 0], fovDeg: 40, width: 100, height: 100 });
    expect(Number.isFinite(up.distance)).toBe(true);
  });
});
