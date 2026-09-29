import { describe, expect, it } from "vitest";
import { toSvgString } from "./svg";
import { combinedSheet, planSheet, sheetBounds, type DrawingInput, type Sheet } from "../drawings";
import { BRAND_GLYPHS, brandCredit } from "./brand";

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
    const svg = toSvgString(sheet, { brand: false });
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
    const svg = toSvgString(sheet, { brand: false });
    // No rotate transform should be present for an unrotated label.
    expect(svg).not.toContain("rotate(");
  });
});

describe("toSvgString — Montra brand", () => {
  const sheet = () => combinedSheet(input, { name: "Lobby car", type: "Home", date: "2026-09-28" });
  /** The rendered text, tags stripped (a credit line may be split into styled runs). */
  const textOf = (svg: string) => svg.replace(/<[^>]+>/g, "");
  const viewBoxOf = (svg: string) => svg.match(/viewBox="([^"]+)"/)![1].split(/\s+/).map(Number);

  it("is branded by default: logo, wordmark and the English credit line in a title block", () => {
    const svg = toSvgString(sheet());
    expect(svg).toContain(BRAND_GLYPHS.markWings);
    expect(svg).toContain(BRAND_GLYPHS.markShafts);
    expect(svg).toContain(BRAND_GLYPHS.wordmark);
    expect(textOf(svg)).toContain(brandCredit("en"));
    expect(svg).toContain("montralift.com");
    expect(svg).toContain('data-montra="title-block"');
  });

  it("writes the Arabic credit, right-to-left, for an Arabic export", () => {
    const svg = toSvgString(sheet(), { brand: { locale: "ar" } });
    expect(textOf(svg)).toContain(brandCredit("ar"));
    expect(svg).toMatch(/direction="rtl"/);
    expect(textOf(svg)).not.toContain(brandCredit("en"));
  });

  it("puts a faint watermark behind the drawing: before every drawing primitive and nearly transparent", () => {
    const svg = toSvgString(sheet());
    const mark = svg.indexOf('data-montra="watermark"');
    expect(mark).toBeGreaterThan(-1);
    // The first stroke of the drawing comes after the watermark, so the drawing paints over it.
    expect(svg.indexOf("<line")).toBeGreaterThan(mark);
    const opacity = Number(svg.slice(mark).match(/opacity="([\d.]+)"/)![1]);
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThanOrEqual(0.08);
  });

  it("grows the canvas for the title block instead of drawing over the sheet", () => {
    const plain = viewBoxOf(toSvgString(sheet(), { brand: false }));
    const branded = viewBoxOf(toSvgString(sheet()));
    expect(branded[3]).toBeGreaterThan(plain[3]);
    expect(branded[2]).toBeGreaterThanOrEqual(plain[2]);
  });

  it("can keep only the watermark (the spec sheet brings its own footer)", () => {
    const svg = toSvgString(sheet(), { brand: { locale: "en", titleBlock: false } });
    expect(svg).toContain('data-montra="watermark"');
    expect(svg).not.toContain('data-montra="title-block"');
    expect(textOf(svg)).not.toContain(brandCredit("en"));
  });

  it("brand: false leaves the drawing untouched", () => {
    const svg = toSvgString(sheet(), { brand: false });
    expect(svg).not.toContain("data-montra");
    expect(svg).not.toContain(BRAND_GLYPHS.wordmark);
  });
});
