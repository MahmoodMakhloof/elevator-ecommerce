import { describe, expect, it } from "vitest";
import { dragOffset, editPoints, grabbedIndex, isDraggable, quickCardAt, wallPoint } from "./quick-parts";
import { QUICK_AR, QUICK_EN } from "./studio-i18n-quick";
import type { CabinLayout } from "./layout";

const dimensions = { widthMm: 1100, depthMm: 1400, heightMm: 2300 };
const doors = [{ id: "d1", wall: "FRONT" as const, offsetMm: 150, widthMm: 800 }];
const layout = { handrail: { walls: ["LEFT"], heightMm: 900 }, mirror: { wall: "BACK", offsetMm: 200, widthMm: 700, bottomMm: 900, heightMm: 1000 }, skirtingMm: 100 } as unknown as CabinLayout;

describe("editing on the cabin", () => {
  it("runs along each wall the way the plan does", () => {
    expect(wallPoint("FRONT", 0, 0, dimensions)).toEqual([-0.55, 0, 0.7]);
    expect(wallPoint("BACK", 1100, 1000, dimensions)).toEqual([0.55, 1, -0.7]);
    expect(wallPoint("LEFT", 0, 0, dimensions)).toEqual([-0.55, 0, -0.7]);
    expect(wallPoint("RIGHT", 1400, 0, dimensions)).toEqual([0.55, 0, 0.7]);
  });

  it("gives every part one point, and none to a part that is not there", () => {
    const points = editPoints({ dimensions, doors, cop: { wall: "RIGHT", offsetMm: 900 }, layout });
    expect(points.map((p) => p.key)).toEqual(["CEILING", "FLOOR", "WALL:FRONT", "WALL:BACK", "WALL:LEFT", "WALL:RIGHT", "DOOR:d1", "COP", "MIRROR", "HANDRAIL"]);
    expect(new Set(points.map((p) => p.at.join())).size).toBe(points.length);
    const bare = editPoints({ dimensions, doors, cop: null, layout: { ...layout, mirror: null, handrail: { ...layout.handrail, walls: [] } } });
    expect(bare.map((p) => p.key)).not.toContain("MIRROR");
  });

  it("takes the mirror under the finger when a wall has two", () => {
    const two = [{ wall: "BACK" as const, offsetMm: 0, widthMm: 300 }, { wall: "BACK" as const, offsetMm: 600, widthMm: 300 }, { wall: "LEFT" as const, offsetMm: 0, widthMm: 300 }];
    expect(grabbedIndex(two, "BACK", 700)).toBe(1);
    expect(grabbedIndex(two, "LEFT", 1200)).toBe(2);
    expect(grabbedIndex(two, "RIGHT", 100)).toBe(-1);
  });

  it("keeps a dragged part on its wall and settles it in the middle", () => {
    expect(dragOffset(-50, 300, 1100)).toBe(0);
    expect(dragOffset(2000, 300, 1100)).toBe(800);
    expect(dragOffset(420, 300, 1100)).toBe(400);
    expect(dragOffset(500, 300, 1100)).toBe(500);
  });

  it("puts the desktop card beside the cabin, on the tapped side, inside the canvas", () => {
    const canvas = { width: 942, height: 712 };
    const right = quickCardAt({ x: 500, y: 300 }, canvas, true);
    const left = quickCardAt({ x: 400, y: 690 }, canvas, true);
    expect(right.x + 284).toBeLessThanOrEqual(930);
    expect(right.x).toBeGreaterThan(640);
    expect(right.y).toBeGreaterThanOrEqual(104);
    expect(left.x + 284).toBeLessThan(300);
    expect(left.y + 480).toBeLessThanOrEqual(canvas.height - 56);
    expect(quickCardAt({ x: 10, y: 10 }, { width: 300, height: 300 }, true)).toEqual({ x: 12, y: 56 });
  });

  it("only fixtures slide", () => {
    expect(["DOOR:x", "COP", "MIRROR", "FEATURE_PANEL"].every(isDraggable)).toBe(true);
    expect(["WALL:BACK", "FLOOR", "CEILING", "HANDRAIL", null].some(isDraggable)).toBe(false);
  });

  it("says everything in both languages", () => {
    expect(Object.keys(QUICK_AR).sort()).toEqual(Object.keys(QUICK_EN).sort());
  });
});
