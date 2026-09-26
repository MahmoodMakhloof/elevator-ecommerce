import { describe, expect, it } from "vitest";
import {
  combinedSheet,
  dimLine,
  doorSymbol,
  elevationSheet,
  planSheet,
  sheetBounds,
  type DrawingInput,
  type Prim,
} from "./drawings";
import type { DoorOpening, DoorPlacement, WallId } from "./geometry";

const input = {
  dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
  doors: [{ id: "d", wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 2100, opening: "CENTER" }],
  cop: { wall: "FRONT", offsetMm: 980 },
  copWidthMm: 80,
} as const;

const withDoor = (wall: WallId, offsetMm: number, widthMm: number, opening?: DoorOpening): DrawingInput => ({
  dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
  doors: [{ id: "x", wall, offsetMm, widthMm, heightMm: 2100, opening }],
  cop: null,
  copWidthMm: 80,
});

const texts = (prims: Prim[]) => prims.filter((p) => p.t === "text").map((p: any) => p.text as string);
const doorPrims = (prims: Prim[]) => prims.filter((p) => p.layer === "DOORS");
/** Every x/y a DOORS prim touches (line ends, arc extremes, rect corners). */
const doorXs = (prims: Prim[]) =>
  doorPrims(prims).flatMap((p: any) => (p.t === "line" ? [p.x1, p.x2] : p.t === "arc" ? [p.cx - p.r, p.cx + p.r] : []));
const doorYs = (prims: Prim[]) =>
  doorPrims(prims).flatMap((p: any) => (p.t === "line" ? [p.y1, p.y2] : []));

describe("planSheet", () => {
  it("plan labels overall width and depth", () => {
    expect(texts(planSheet(input as any).prims)).toEqual(expect.arrayContaining(["1100", "1400", "800"]));
  });

  it("labels the door's offset from its wall start corner", () => {
    expect(texts(planSheet(input as any).prims)).toContain("150");
  });

  it("a FRONT door opening is a gap in the bottom wall at the right x", () => {
    const xs = doorXs(planSheet(input as any).prims);
    expect(xs.length).toBeGreaterThan(0);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(150 - 1);
    expect(Math.max(...xs)).toBeLessThanOrEqual(950 + 1);
    // FRONT is the bottom edge: leaves sit just inside y = 0.
    const ys = doorYs(planSheet(input as any).prims);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThan(200);
    // …and the inner wall line really is cut there.
    const innerFront = planSheet(input as any).prims.filter(
      (p: any) => p.layer === "CABIN" && p.t === "line" && p.y1 === 0 && p.y2 === 0,
    ) as any[];
    const coversGap = innerFront.some((l) => Math.min(l.x1, l.x2) < 550 && Math.max(l.x1, l.x2) > 550);
    expect(coversGap).toBe(false);
  });

  it("BACK wall offsets run left to right along the top edge", () => {
    const prims = planSheet(withDoor("BACK", 200, 600)).prims;
    const xs = doorXs(prims);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(200 - 1);
    expect(Math.max(...xs)).toBeLessThanOrEqual(800 + 1);
    const ys = doorYs(prims);
    expect(Math.min(...ys)).toBeGreaterThan(1400 - 200);
    expect(Math.max(...ys)).toBeLessThanOrEqual(1400);
  });

  it("LEFT wall offsets run from the top corner downward", () => {
    const prims = planSheet(withDoor("LEFT", 100, 800)).prims;
    const ys = doorYs(prims);
    expect(ys.length).toBeGreaterThan(0);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(1400 - 900 - 1);
    expect(Math.max(...ys)).toBeLessThanOrEqual(1400 - 100 + 1);
    const xs = doorPrims(prims).flatMap((p: any) => (p.t === "line" ? [p.x1, p.x2] : []));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(200);
  });

  it("RIGHT wall offsets run from the top corner downward on the right edge", () => {
    const prims = planSheet(withDoor("RIGHT", 300, 700)).prims;
    const ys = doorYs(prims);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(1400 - 1000 - 1);
    expect(Math.max(...ys)).toBeLessThanOrEqual(1400 - 300 + 1);
    const xs = doorPrims(prims).flatMap((p: any) => (p.t === "line" ? [p.x1, p.x2] : []));
    expect(Math.min(...xs)).toBeGreaterThan(1100 - 200);
    expect(Math.max(...xs)).toBeLessThanOrEqual(1100);
  });

  it("SWING draws an arc; CENTER does not", () => {
    const arcs = (o: DoorOpening) =>
      doorPrims(planSheet(withDoor("FRONT", 150, 800, o)).prims).filter((p) => p.t === "arc").length;
    expect(arcs("SWING")).toBe(1);
    expect(arcs("CENTER")).toBe(0);
  });

  it("the SWING arc is a 90° sweep of radius = door width, hinged at the leading jamb", () => {
    const arc = doorPrims(planSheet(withDoor("FRONT", 150, 800, "SWING")).prims).find((p) => p.t === "arc") as any;
    expect(arc).toMatchObject({ cx: 150, cy: 0, r: 800 });
    expect(((arc.a1 - arc.a0) % 360 + 360) % 360).toBe(90);
  });

  it("a door without an opening type draws like CENTER", () => {
    const a = doorSymbol({ id: "a", wall: "FRONT", offsetMm: 150, widthMm: 800 }, input.dimensions);
    const b = doorSymbol({ id: "a", wall: "FRONT", offsetMm: 150, widthMm: 800, opening: "CENTER" }, input.dimensions);
    expect(a).toEqual(b);
  });

  it("SIDE_2 / SIDE_3 draw 2 / 3 leaves; VERTICAL_BIPARTING a dashed line", () => {
    const d = (opening: DoorOpening): DoorPlacement => ({ id: "a", wall: "FRONT", offsetMm: 150, widthMm: 800, opening });
    expect(doorSymbol(d("SIDE_2"), input.dimensions).filter((p) => p.t === "line")).toHaveLength(2);
    expect(doorSymbol(d("SIDE_3"), input.dimensions).filter((p) => p.t === "line")).toHaveLength(3);
    const vb = doorSymbol(d("VERTICAL_BIPARTING"), input.dimensions);
    expect(vb.some((p) => p.t === "line" && p.dash)).toBe(true);
  });

  it("door symbol prims carry the door id so a renderer can highlight them", () => {
    const prims = doorSymbol({ id: "door-7", wall: "LEFT", offsetMm: 0, widthMm: 700 }, input.dimensions);
    expect(prims.every((p) => p.ref === "door-7" && p.layer === "DOORS")).toBe(true);
  });

  it("marks the COP on its wall with the given width", () => {
    const cop = planSheet(input as any).prims.filter((p) => p.layer === "COP" && p.t === "rect") as any[];
    expect(cop).toHaveLength(1);
    expect(cop[0].x).toBe(980);
    expect(cop[0].w).toBe(80);
  });

  it("reports a sheet size that covers every prim", () => {
    const s = planSheet(input as any);
    const b = sheetBounds(s);
    expect(s.width).toBeCloseTo(b.maxX - b.minX);
    expect(s.height).toBeCloseTo(b.maxY - b.minY);
    expect(b.minX).toBeLessThan(0); // walls + dims sit outside the cabin
    expect(b.maxX).toBeGreaterThan(1100);
  });
});

describe("elevationSheet", () => {
  it("front elevation labels door height", () => {
    expect(elevationSheet(input as any, "FRONT").prims.some((p: any) => p.t === "text" && p.text === "2100")).toBe(true);
  });

  it("front elevation is W × H with overall labels and the door at its offset", () => {
    const s = elevationSheet(input as any, "FRONT");
    expect(texts(s.prims)).toEqual(expect.arrayContaining(["1100", "2300", "800"]));
    const door = s.prims.find((p) => p.layer === "DOORS" && p.t === "rect") as any;
    expect(door).toMatchObject({ x: 150, y: 0, w: 800, h: 2100 });
    const outline = s.prims.find((p) => p.layer === "CABIN" && p.t === "rect") as any;
    expect(outline).toMatchObject({ x: 0, y: 0, w: 1100, h: 2300 });
  });

  it("CENTER shows a vertical seam at mid-width", () => {
    const s = elevationSheet(input as any, "FRONT");
    const seams = s.prims.filter((p: any) => p.layer === "DOORS" && p.t === "line" && p.x1 === 550 && p.x2 === 550);
    expect(seams).toHaveLength(1);
  });

  it("draws the COP in the 1100 → 1400 mm band at copWidthMm", () => {
    const cop = elevationSheet(input as any, "FRONT").prims.find((p) => p.layer === "COP" && p.t === "rect") as any;
    expect(cop).toMatchObject({ x: 980, y: 1100, w: 80, h: 300 });
  });

  it("side elevation is D × H and only shows LEFT-wall doors", () => {
    const front = elevationSheet(input as any, "LEFT");
    expect(texts(front.prims)).toEqual(expect.arrayContaining(["1400", "2300"]));
    expect(front.prims.filter((p) => p.layer === "DOORS")).toHaveLength(0);
    expect(front.prims.filter((p) => p.layer === "COP")).toHaveLength(0);
    const left = elevationSheet(withDoor("LEFT", 100, 800), "LEFT");
    expect(left.prims.find((p) => p.layer === "DOORS" && p.t === "rect")).toMatchObject({ x: 100, w: 800 });
  });
});

describe("combinedSheet", () => {
  it("combined sheet contains all three drawings side by side and the title", () => {
    const s = combinedSheet(input as any, { name: "Villa lift", type: "PASSENGER", date: "2026-09-27" });
    expect(s.width).toBeGreaterThan(1100 + 1400 + 1100 + 2 * 600);
    const t = texts(s.prims);
    expect(t).toEqual(expect.arrayContaining(["Villa lift", "PASSENGER", "2026-09-27"]));
    const b = sheetBounds(s);
    expect(b.minX).toBeCloseTo(0);
    expect(b.minY).toBeCloseTo(0);
    // Three cabin outlines/walls: one plan, two elevations.
    expect(s.prims.filter((p) => p.layer === "CABIN" && p.t === "rect")).toHaveLength(2);
    // Title row sits underneath every drawing.
    const title = s.prims.find((p: any) => p.t === "text" && p.text === "Villa lift") as any;
    const cabinYs = s.prims
      .filter((p) => p.layer === "CABIN")
      .flatMap((p: any) => (p.t === "line" ? [p.y1, p.y2] : p.t === "rect" ? [p.y] : []));
    expect(title.y).toBeLessThan(Math.min(...cabinYs));
  });
});

describe("dimLine", () => {
  it("draws two extension lines, the dim line, two ticks and a centred label", () => {
    const prims = dimLine(0, 0, 1000, 0, -300, "1000");
    expect(prims.filter((p) => p.t === "line")).toHaveLength(5);
    const label = prims.find((p) => p.t === "text") as any;
    expect(label).toMatchObject({ text: "1000", anchor: "middle", layer: "DIMS" });
    expect(label.x).toBe(500);
    expect(label.y).toBeLessThan(-300);
    const dim = prims.find((p: any) => p.t === "line" && p.x1 === 0 && p.x2 === 1000) as any;
    expect(dim.y1).toBe(-300);
    expect(dim.y2).toBe(-300);
  });

  it("vertical dimension text reads bottom-to-top", () => {
    const label = dimLine(0, 1000, 0, 0, 200, "1000").find((p) => p.t === "text") as any;
    expect(label.rotate).toBe(90);
    expect(label.y).toBe(500);
  });
});
