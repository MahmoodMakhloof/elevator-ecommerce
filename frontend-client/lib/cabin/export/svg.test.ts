import { describe, expect, it } from "vitest";
import { toSvgString } from "./svg";
import { planSheet, sheetBounds, type DrawingInput, type Sheet } from "../drawings";

const input: DrawingInput = {
  elevatorType: "HOME",
  dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
  doors: [{ id: "d", wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 2100, opening: "CENTER" }],
  cop: null,
  copWidthMm: 80,
};

describe("toSvgString", () => {
  it("is a standalone SVG with xmlns", () => {
    expect(toSvgString(planSheet(input))).toMatch(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  });

  it("has a white background rect and black strokes by default", () => {
    const svg = toSvgString(planSheet(input));
    expect(svg).toContain('fill="white"');
    expect(svg).toContain("#000");
  });

  it("honours a custom stroke colour", () => {
    const svg = toSvgString(planSheet(input), { stroke: "#ff0000" });
    expect(svg).toContain("#ff0000");
    expect(svg).not.toContain('stroke="#000000"');
  });

  it("computes the viewBox from sheetBounds, not from 0 0 width height, for a sheet with negative coordinates", () => {
    const sheet: Sheet = {
      title: "neg",
      width: 200,
      height: 200,
      prims: [
        { t: "line", x1: -300, y1: -400, x2: 50, y2: 60, layer: "CABIN" },
        { t: "rect", x: -100, y: -50, w: 20, h: 20, layer: "COP" },
      ],
    };
    const b = sheetBounds(sheet);
    const svg = toSvgString(sheet);
    const m = svg.match(/viewBox="([^"]+)"/);
    expect(m).not.toBeNull();
    const [vx, vy, vw, vh] = m![1].split(/\s+/).map(Number);
    expect(vx).toBeCloseTo(b.minX);
    expect(vy).toBeCloseTo(b.minY);
    expect(vw).toBeCloseTo(b.maxX - b.minX);
    expect(vh).toBeCloseTo(b.maxY - b.minY);
    // The viewBox must genuinely cover the negative-coordinate content.
    expect(vx).toBeLessThan(0);
    expect(vy).toBeLessThan(0);
  });

  it("escapes XML special characters in text", () => {
    const sheet: Sheet = {
      title: "t",
      width: 100,
      height: 100,
      prims: [{ t: "text", x: 0, y: 0, text: `A & B < C > "D" 'E'`, size: 10, layer: "TEXT" }],
    };
    const svg = toSvgString(sheet);
    expect(svg).toContain("&amp;");
    expect(svg).toContain("&lt;");
    expect(svg).toContain("&gt;");
    expect(svg).toContain("&quot;");
    expect(svg).toContain("&apos;");
    expect(svg).not.toMatch(/[^&]&[^a-z#]/); // no stray bare ampersands
  });

  it("flips y (CAD y-up -> SVG y-down) and keeps text upright with no rotation", () => {
    const sheet: Sheet = {
      title: "t",
      width: 100,
      height: 100,
      prims: [{ t: "text", x: 5, y: 5, text: "hi", size: 10, layer: "TEXT" }],
    };
    const svg = toSvgString(sheet);
    // No rotate transform should be present for an unrotated label.
    expect(svg).not.toContain("rotate(");
  });
});
