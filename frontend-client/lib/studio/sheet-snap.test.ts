import { describe, expect, it } from "vitest";
import { dragHeight, settleSnap, snapHeights, stepSnap, toggleSnap } from "./sheet-snap";

describe("studio sheet snaps", () => {
  it("sizes peek, half and full from the viewport, never taller than the room", () => {
    expect(snapHeights(844)).toEqual([422, 523, 743]);
    expect(snapHeights(844, 700)).toEqual([422, 523, 700]);
    expect(snapHeights(800, -5)).toEqual([0, 0, 0]);
  });

  it("settles a slow release on the nearest snap", () => {
    const h = [400, 500, 700];
    expect(settleSnap(430, 0, h)).toBe(0);
    expect(settleSnap(470, 0.1, h)).toBe(1);
    expect(settleSnap(640, -0.2, h)).toBe(2);
    expect(settleSnap(1000, 0, h)).toBe(2);
    expect(settleSnap(100, 0, h)).toBe(0);
  });

  it("carries a flick on to the next snap in its direction", () => {
    const h = [400, 500, 700];
    expect(settleSnap(420, 1, h)).toBe(1);
    expect(settleSnap(500, 1, h)).toBe(2);
    expect(settleSnap(690, -1, h)).toBe(1);
    expect(settleSnap(480, -1, h)).toBe(0);
    expect(settleSnap(800, 1, h)).toBe(2);
    expect(settleSnap(300, -1, h)).toBe(0);
  });

  it("steps and toggles within range", () => {
    expect(stepSnap(0, -1)).toBe(0);
    expect(stepSnap(0, 1)).toBe(1);
    expect(stepSnap(2, 1)).toBe(2);
    expect(toggleSnap(0)).toBe(2);
    expect(toggleSnap(1)).toBe(2);
    expect(toggleSnap(2)).toBe(0);
  });

  it("follows the finger between the bounds and gives a little past them", () => {
    expect(dragHeight(400, -100, 160, 700)).toBe(500);
    expect(dragHeight(400, 100, 160, 700)).toBe(300);
    expect(dragHeight(600, -200, 160, 700)).toBe(715);
    expect(dragHeight(200, 140, 160, 700)).toBe(145);
  });
});
