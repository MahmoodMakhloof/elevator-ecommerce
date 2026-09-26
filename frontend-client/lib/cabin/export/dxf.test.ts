import { describe, expect, it } from "vitest";
import { toDxf } from "./dxf";
import type { Sheet } from "../drawings";

describe("toDxf", () => {
  it("writes a well-formed R12 file", () => {
    const dxf = toDxf({
      title: "t",
      width: 100,
      height: 100,
      prims: [
        { t: "line", x1: 0, y1: 0, x2: 100, y2: 0, layer: "CABIN" },
        { t: "rect", x: 0, y: 0, w: 10, h: 10, layer: "COP" },
        { t: "arc", cx: 0, cy: 0, r: 5, a0: 0, a1: 90, layer: "DOORS" },
        { t: "text", x: 1, y: 1, text: "1100", size: 50, layer: "DIMS", anchor: "middle" },
      ],
    });
    const lines = dxf.split("\n");
    expect(lines.length % 2).toBe(0); // group code / value pairs
    expect(dxf).toContain("AC1009");
    expect((dxf.match(/\n\s*0\nLINE\n/g) ?? []).length).toBe(5);
    expect(dxf).toContain("\nARC\n");
    expect(dxf).toContain("\n1100\n");
    expect(dxf.trimEnd().endsWith("EOF")).toBe(true);
    for (const layer of ["CABIN", "DOORS", "COP", "DIMS", "TEXT"]) expect(dxf).toContain(`\n${layer}\n`);
  });

  it("strips non-ASCII from TEXT (R12 is ASCII)", () => {
    const sheet: Sheet = {
      title: "t",
      width: 100,
      height: 100,
      prims: [{ t: "text", x: 0, y: 0, text: "باب 800", size: 50, layer: "DIMS" }],
    };
    const dxf = toDxf(sheet);
    expect(dxf).toContain("800");
    expect(/[؀-ۿ]/.test(dxf)).toBe(false);
  });

  it("skips a TEXT entity that becomes empty after ASCII stripping", () => {
    const sheet: Sheet = {
      title: "t",
      width: 100,
      height: 100,
      prims: [
        { t: "text", x: 0, y: 0, text: "باب", size: 50, layer: "DIMS" },
        { t: "line", x1: 0, y1: 0, x2: 1, y2: 1, layer: "CABIN" },
      ],
    };
    const dxf = toDxf(sheet);
    // "TEXT" still appears as the TEXT layer's name in the LAYER table; only
    // the entity marker ("0" / "TEXT" pair inside ENTITIES) must be absent.
    expect((dxf.match(/\n0\nTEXT\n/g) ?? []).length).toBe(0);
  });

  it("emits $EXTMIN/$EXTMAX from the sheet's real bounds, including negative coordinates", () => {
    const sheet: Sheet = {
      title: "t",
      width: 100,
      height: 100,
      prims: [
        { t: "line", x1: -50, y1: -20, x2: 100, y2: 30, layer: "CABIN" },
      ],
    };
    const dxf = toDxf(sheet);
    expect(dxf).toContain("$EXTMIN");
    expect(dxf).toContain("$EXTMAX");
    expect(dxf).toContain("-50.0");
    expect(dxf).toContain("-20.0");
  });

  it("marks a dashed line with the DASHED linetype", () => {
    const sheet: Sheet = {
      title: "t",
      width: 10,
      height: 10,
      prims: [{ t: "line", x1: 0, y1: 0, x2: 1, y2: 1, layer: "DOORS", dash: true }],
    };
    const dxf = toDxf(sheet);
    expect(dxf).toContain("\nDASHED\n");
  });
});
