import { describe, expect, it } from "vitest";
import { toDxf } from "./dxf";
import type { Sheet } from "../drawings";
import { DXF_BRAND } from "./brand";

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
    }, { brand: false });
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
    const dxf = toDxf(sheet, { brand: false });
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
    const dxf = toDxf(sheet, { brand: false });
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

describe("toDxf — Montra title block", () => {
  const sheet: Sheet = {
    title: "t",
    width: 3000,
    height: 2000,
    prims: [
      { t: "line", x1: 0, y1: 0, x2: 3000, y2: 0, layer: "CABIN" },
      { t: "line", x1: 0, y1: 0, x2: 0, y2: 2000, layer: "CABIN" },
    ],
  };

  /** Every entity as { type, layer, codes } (group code → values). */
  function entities(dxf: string) {
    const lines = dxf.split("\n");
    const start = lines.indexOf("ENTITIES");
    const out: Array<{ type: string; codes: Map<string, string[]> }> = [];
    for (let i = start + 1; i < lines.length - 1; i += 2) {
      const [code, value] = [lines[i].trim(), lines[i + 1]];
      if (code === "0") {
        if (value === "ENDSEC") break;
        out.push({ type: value, codes: new Map() });
      } else out.at(-1)?.codes.set(code, [...(out.at(-1)!.codes.get(code) ?? []), value]);
    }
    return out.map((e) => ({ type: e.type, layer: e.codes.get("8")?.[0], codes: e.codes }));
  }

  it("is branded by default with a framed block on its own grey MONTRA layer", () => {
    const dxf = toDxf(sheet);
    // Layer table: MONTRA exists with ACI 8.
    expect(dxf).toMatch(new RegExp(`\n0\nLAYER\n2\n${DXF_BRAND.layer}\n70\n0\n62\n${DXF_BRAND.color}\n`));
    const mine = entities(dxf).filter((e) => e.layer === DXF_BRAND.layer);
    const texts = mine.filter((e) => e.type === "TEXT").map((e) => e.codes.get("1")![0]);
    expect(texts).toContain("MONTRA CABIN STUDIO");
    expect(texts).toContain("montralift.com");
    // A closed frame: at least four lines on the layer.
    expect(mine.filter((e) => e.type === "LINE").length).toBeGreaterThanOrEqual(4);
  });

  it("keeps the brand ASCII (R12) and off the drawing's own layers", () => {
    const dxf = toDxf(sheet);
    expect(/[^\x09\x0a\x0d\x20-\x7e]/.test(dxf)).toBe(false);
    const onDrawingLayers = entities(dxf).filter((e) => e.layer !== DXF_BRAND.layer);
    expect(onDrawingLayers.every((e) => !(e.codes.get("1") ?? []).some((v) => /MONTRA|montralift/.test(v)))).toBe(true);
  });

  it("puts the block below the drawing, inside the extents", () => {
    const dxf = toDxf(sheet);
    const mine = entities(dxf).filter((e) => e.layer === DXF_BRAND.layer);
    const ys = mine.flatMap((e) => [...(e.codes.get("20") ?? []), ...(e.codes.get("21") ?? [])]).map(Number);
    expect(Math.max(...ys)).toBeLessThan(0); // entirely under the drawing (which starts at y = 0)
    const extMinY = Number(dxf.split("\n")[dxf.split("\n").indexOf("$EXTMIN") + 4]);
    expect(extMinY).toBeLessThanOrEqual(Math.min(...ys));
  });

  it("brand: false writes no MONTRA layer", () => {
    expect(toDxf(sheet, { brand: false })).not.toContain(DXF_BRAND.layer);
  });
});
