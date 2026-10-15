import { describe, expect, it } from "vitest";
import {
  arrowDirection,
  canDelete,
  canMove,
  nudgeAlongWall,
  nudgeCop,
  nudgeDoorOffset,
  nudgeStep,
  planItemKey,
  planItemLabel,
  planItems,
  wallChain,
} from "./plan-keyboard";
import type { DoorPlacement } from "./geometry";
import type { CabinLayout } from "./layout";

const dims = { widthMm: 1400, depthMm: 1400, heightMm: 2300 };
const doors: DoorPlacement[] = [
  { id: "a", wall: "FRONT", offsetMm: 100, widthMm: 800 },
  { id: "b", wall: "LEFT", offsetMm: 300, widthMm: 700 },
];
const layout: CabinLayout = {
  handrail: { walls: ["RIGHT", "BACK"], heightMm: 900 },
  mirror: { wall: "BACK", offsetMm: 300, widthMm: 800, bottomMm: 960, heightMm: 1000 },
  featurePanel: { wall: "RIGHT", offsetMm: 200, widthMm: 400, optionId: null, led: true },
  skirtingMm: 100,
};

describe("tab order", () => {
  it("walls, then doors, the panel, the mirror, the feature panel and each handrail", () => {
    const keys = planItems(doors, { wall: "FRONT", offsetMm: 1000 }, layout).map(planItemKey);
    expect(keys).toEqual([
      "wall:FRONT",
      "wall:BACK",
      "wall:LEFT",
      "wall:RIGHT",
      "door:a",
      "door:b",
      "cop",
      "mirror",
      "featurePanel",
      "handrail:RIGHT",
      "handrail:BACK",
    ]);
  });

  it("leaves out what the design does not have", () => {
    expect(planItems(doors, null, null).map(planItemKey)).toEqual(["wall:FRONT", "wall:BACK", "wall:LEFT", "wall:RIGHT", "door:a", "door:b"]);
  });

  it("only doors, the panel, the mirror and the feature panel move; walls and the panel are not deleted", () => {
    expect(canMove({ kind: "door", id: "a", wall: "FRONT" })).toBe(true);
    expect(canMove({ kind: "handrail", wall: "BACK" })).toBe(false);
    expect(canMove({ kind: "wall", wall: "BACK" })).toBe(false);
    expect(canDelete({ kind: "cop", wall: "FRONT" })).toBe(false);
    expect(canDelete({ kind: "wall", wall: "FRONT" })).toBe(false);
    expect(canDelete({ kind: "handrail", wall: "BACK" })).toBe(true);
  });
});

describe("step sizes and directions", () => {
  it("10 mm, Shift 1 mm, Alt 100 mm", () => {
    expect(nudgeStep({})).toBe(10);
    expect(nudgeStep({ shiftKey: true })).toBe(1);
    expect(nudgeStep({ altKey: true })).toBe(100);
    expect(nudgeStep({ altKey: true, shiftKey: true })).toBe(100);
  });

  it("right/down forward, left/up back, anything else nothing", () => {
    expect(arrowDirection("ArrowRight")).toBe(1);
    expect(arrowDirection("ArrowDown")).toBe(1);
    expect(arrowDirection("ArrowLeft")).toBe(-1);
    expect(arrowDirection("ArrowUp")).toBe(-1);
    expect(arrowDirection("Enter")).toBe(0);
  });
});

describe("nudging", () => {
  it("moves a door by the step and stops at the corner", () => {
    expect(nudgeDoorOffset(doors[0], doors, dims, 10)).toBe(110);
    expect(nudgeDoorOffset(doors[0], doors, dims, -1)).toBe(99);
    expect(nudgeDoorOffset(doors[0], doors, dims, -1000)).toBe(0);
    expect(nudgeDoorOffset(doors[0], doors, dims, 10000)).toBe(600);
  });

  it("never pushes a door into its neighbour on the same wall", () => {
    const pair: DoorPlacement[] = [
      { id: "x", wall: "FRONT", offsetMm: 0, widthMm: 500 },
      { id: "y", wall: "FRONT", offsetMm: 700, widthMm: 500 },
    ];
    // 100 mm frame gap kept: x stops at 700 - 100 - 500 = 100.
    expect(nudgeDoorOffset(pair[0], pair, dims, 1000)).toBe(100);
  });

  it("keeps the panel clear of doors", () => {
    const cop = { wall: "FRONT" as const, offsetMm: 1000 };
    expect(nudgeCop(cop, doors, dims, 10).offsetMm).toBe(1010);
    expect(nudgeCop(cop, doors, dims, -1000).offsetMm).toBe(1000); // door a ends at 900 + 100 gap
    expect(nudgeCop(cop, doors, dims, 1000).offsetMm).toBe(1100);
  });

  it("keeps a mirror or panel on its wall", () => {
    expect(nudgeAlongWall(layout.mirror!, dims, 100).offsetMm).toBe(400);
    expect(nudgeAlongWall(layout.mirror!, dims, -1000).offsetMm).toBe(0);
    expect(nudgeAlongWall(layout.mirror!, dims, 5000).offsetMm).toBe(600);
  });
});

describe("measurement chains", () => {
  it("corner → door → corner on a wall with one door", () => {
    expect(wallChain("FRONT", doors, null, dims)).toEqual([
      { from: 0, to: 100, kind: "gap" },
      { from: 100, to: 900, kind: "item" },
      { from: 900, to: 1400, kind: "gap" },
    ]);
  });

  it("includes the panel and the gap between it and the door", () => {
    expect(wallChain("FRONT", doors, { wall: "FRONT", offsetMm: 1000 }, dims)).toEqual([
      { from: 0, to: 100, kind: "gap" },
      { from: 100, to: 900, kind: "item" },
      { from: 900, to: 1000, kind: "gap" },
      { from: 1000, to: 1300, kind: "item" },
      { from: 1300, to: 1400, kind: "gap" },
    ]);
  });

  it("a door flush with a corner has no zero-length gap; a bare wall has no chain", () => {
    const flush: DoorPlacement[] = [{ id: "f", wall: "BACK", offsetMm: 0, widthMm: 1400 }];
    expect(wallChain("BACK", flush, null, dims)).toEqual([{ from: 0, to: 1400, kind: "item" }]);
    expect(wallChain("RIGHT", doors, null, dims)).toEqual([]);
  });
});

describe("screen-reader labels", () => {
  it("names the item, its wall and position in both languages", () => {
    const ctx = { doors, cop: { wall: "FRONT" as const, offsetMm: 1000 }, layout, dims };
    expect(planItemLabel({ kind: "door", id: "a", wall: "FRONT" }, ctx).en).toBe("Door 1 on the front wall, 800 mm wide, 100 mm from the corner");
    expect(planItemLabel({ kind: "door", id: "a", wall: "FRONT" }, ctx).ar).toContain("باب 1");
    expect(planItemLabel({ kind: "wall", wall: "LEFT" }, ctx).en).toBe("The left wall");
    expect(planItemLabel({ kind: "handrail", wall: "BACK" }, ctx).en).toContain("900 mm");
    expect(planItemLabel({ kind: "cop", wall: "FRONT" }, ctx).en).toContain("1000 mm");
  });
});
