import { describe, expect, it } from "vitest";
import type { DoorPlacement } from "@/lib/cabin/geometry";
import { presetPose, wallToModel } from "./presets";
import { nearCorner, openingsOnWall, subtractSpans } from "./spans";

const dims = { widthMm: 1100, depthMm: 1400, heightMm: 2300 };
const door = (wall: DoorPlacement["wall"], offsetMm: number, widthMm = 800): DoorPlacement =>
  ({ id: `${wall}-${offsetMm}`, wall, offsetMm, widthMm, heightMm: 2100, opening: "CENTER" }) as DoorPlacement;

describe("openings on a wall", () => {
  it("measure from the plan's start corner on FRONT/LEFT", () => {
    const [o] = openingsOnWall("FRONT", [door("FRONT", 150)], dims);
    expect(o.from).toBeCloseTo(0.15);
    expect(o.to).toBeCloseTo(0.95);
    expect(o.height).toBeCloseTo(2.1);
  });

  it("run against the frame on BACK/RIGHT (as the 3D view builds them)", () => {
    const [o] = openingsOnWall("BACK", [door("BACK", 100)], dims);
    expect(o.from).toBeCloseTo(1.1 - 0.1 - 0.8);
    const [r] = openingsOnWall("RIGHT", [door("RIGHT", 200, 900)], dims);
    expect(r.from).toBeCloseTo(1.4 - 0.2 - 0.9);
  });

  it("only list that wall's doors, sorted", () => {
    const list = openingsOnWall("FRONT", [door("FRONT", 600, 300), door("LEFT", 0), door("FRONT", 50, 300)], dims);
    expect(list.map((o) => Math.round(o.from * 1000))).toEqual([50, 600]);
  });

  it("never reach the ceiling", () => {
    const tall = { ...door("FRONT", 100), heightMm: 5000 } as DoorPlacement;
    expect(openingsOnWall("FRONT", [tall], dims)[0].height).toBeCloseTo(2.25);
  });
});

describe("span arithmetic", () => {
  it("cuts holes out of a run", () => {
    expect(subtractSpans(0, 2, [{ from: 0.5, to: 1 }])).toEqual([
      { from: 0, to: 0.5 },
      { from: 1, to: 2 },
    ]);
  });

  it("pads holes and drops slivers", () => {
    expect(subtractSpans(0, 1, [{ from: 0.005, to: 0.5 }], 0.004)).toEqual([{ from: 0.504, to: 1 }]);
    expect(subtractSpans(0, 1, [{ from: -1, to: 2 }])).toEqual([]);
  });

  it("knows when a doorway meets a corner", () => {
    expect(nearCorner([{ from: 0.05, to: 0.8 }], 1.1, "start", 0.2)).toBe(true);
    expect(nearCorner([{ from: 0.05, to: 0.8 }], 1.1, "end", 0.2)).toBe(false);
  });
});

describe("photo angles", () => {
  it("places wall frames like the 3D view", () => {
    expect(wallToModel("FRONT", 1.1, 1.4, 0, 0)).toEqual([-0.55, 0.7]);
    const [bx, bz] = wallToModel("BACK", 1.1, 1.4, 0.2, 0);
    expect(bx).toBeCloseTo(0.35);
    expect(bz).toBeCloseTo(-0.7);
    // One step out of the LEFT wall goes to -x.
    const [lx] = wallToModel("LEFT", 1.1, 1.4, 0, 1);
    expect(lx).toBeCloseTo(-1.55);
  });

  it("keeps the current view for 'current'", () => {
    expect(presetPose("current", dims, [])).toBeNull();
  });

  it("stands inside the car for 'inside' and 'corner'", () => {
    for (const angle of ["inside", "corner"] as const) {
      const pose = presetPose(angle, dims, [door("FRONT", 150)])!;
      expect(Math.abs(pose.position[0])).toBeLessThan(0.55);
      expect(Math.abs(pose.position[2])).toBeLessThan(0.7);
      expect(pose.position[1]).toBeLessThan(2.3);
    }
  });

  it("stands on the landing in front of the first doorway for 'entrance'", () => {
    const pose = presetPose("entrance", dims, [door("FRONT", 150)])!;
    expect(pose.position[2]).toBeGreaterThan(0.7 + 1);
    expect(pose.position[0]).toBeCloseTo(-0.55 + 0.55);
    expect(pose.target[2]).toBeLessThan(0);
    const side = presetPose("entrance", dims, [door("LEFT", 300)])!;
    expect(side.position[0]).toBeLessThan(-0.55 - 1);
  });
});
