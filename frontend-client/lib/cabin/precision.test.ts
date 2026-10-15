import { describe, expect, it } from "vitest";
import { dragTarget, reanchor } from "./precision";

describe("plan drag precision", () => {
  const anchor = { pointerMm: 500, offsetMm: 150, fine: false };

  it("snaps a plain drag to 10 mm, measured from where it started", () => {
    expect(dragTarget(anchor, 500, false)).toBe(150);
    expect(dragTarget(anchor, 537, false)).toBe(190);
    expect(dragTarget(anchor, 473, false)).toBe(120);
  });

  it("moves a fifth as far, to the millimetre, with Shift", () => {
    const fine = { ...anchor, fine: true };
    expect(dragTarget(fine, 537, true)).toBe(157);
    expect(dragTarget(fine, 505, true)).toBe(151);
  });

  it("re-anchors where the item is when Shift is pressed or released, so it never jumps", () => {
    const pressed = reanchor(anchor, 620, 270, true);
    expect(pressed).toEqual({ pointerMm: 620, offsetMm: 270, fine: true });
    expect(dragTarget(pressed, 620, true)).toBe(270);
    expect(reanchor(pressed, 700, 286, true)).toBe(pressed);
    const released = reanchor(pressed, 700, 286, false);
    expect(dragTarget(released, 700, false)).toBe(290);
  });
});
