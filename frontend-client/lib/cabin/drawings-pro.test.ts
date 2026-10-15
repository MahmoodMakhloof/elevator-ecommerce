import { describe, expect, it } from "vitest";
import { combinedSheet, elevationSheet, landingSheet, planSheet, type DrawingInput, type Prim } from "./drawings";
import type { CabinLayout } from "./layout";

const layout: CabinLayout = {
  handrail: { walls: [], heightMm: 900 },
  mirror: null,
  featurePanel: null,
  skirtingMm: 100,
};
const input = (l: Partial<CabinLayout> = {}, over: Partial<DrawingInput> = {}): DrawingInput => ({
  elevatorType: "PASSENGER",
  dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
  doors: [{ id: "d1", wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 2100, opening: "CENTER" }],
  cop: { wall: "RIGHT", offsetMm: 100 },
  copWidthMm: 300,
  layout: { ...layout, ...l },
  ...over,
});
const tagged = (prims: Prim[], ref: string) => prims.filter((p) => p.ref === ref);

describe("v2 elevations", () => {
  it("draws panel seams, broken over the doorway, and the mid-rail band cut at the door", () => {
    const sheet = elevationSheet(
      input({
        walls: {
          FRONT: {
            optionId: null,
            split: null,
            glass: false,
            panels: { count: 4, widthMm: null, joint: "V_GROOVE", jointOptionId: null },
            rail: { heightMm: 1000, sizeMm: 80, optionId: null },
          },
        },
      }),
      "FRONT",
    );
    const seams = tagged(sheet.prims, "panels:FRONT") as Array<Extract<Prim, { t: "line" }>>;
    expect(seams.map((s) => s.x1)).toEqual([275, 550, 825]);
    // All three seams fall in the doorway (150–950): they run from the door head up.
    expect(seams.every((s) => s.y1 === 2100 && s.y2 === 2300)).toBe(true);
    const rail = tagged(sheet.prims, "rail:FRONT") as Array<Extract<Prim, { t: "line" }>>;
    // Two edges per piece, two pieces either side of the door.
    expect(rail).toHaveLength(4);
    expect(new Set(rail.map((r) => r.y1))).toEqual(new Set([960, 1040]));
  });

  it("draws an arched mirror with an arc and a rounded one with four", () => {
    const m = { wall: "LEFT" as const, offsetMm: 300, widthMm: 600, bottomMm: 1000, heightMm: 1000 };
    const arch = elevationSheet(input({ mirror: m, mirrorStyle: { shape: "ARCH", radiusMm: 0, frame: "NONE", tint: "CLEAR" } }), "LEFT");
    const arcs = tagged(arch.prims, "mirror").filter((p) => p.t === "arc");
    expect(arcs).toEqual([expect.objectContaining({ cx: 600, cy: 1700, r: 300, a0: 0, a1: 180 })]);
    const rounded = elevationSheet(input({ mirror: m, mirrorStyle: { shape: "ROUNDED", radiusMm: 80, frame: "NONE", tint: "CLEAR" } }), "LEFT");
    expect(tagged(rounded.prims, "mirror").filter((p) => p.t === "arc")).toHaveLength(4);
    const rect = elevationSheet(input({ mirror: m }), "LEFT");
    expect(tagged(rect.prims, "mirror")).toEqual([expect.objectContaining({ t: "rect", w: 600, h: 1000 })]);
  });

  it("draws every feature panel with its band, both mirrors, the ceiling drop and vision windows", () => {
    const sheet = elevationSheet(
      input(
        {
          featurePanels: [
            { wall: "LEFT", offsetMm: 100, widthMm: 300, optionId: null, led: false },
            { wall: "LEFT", offsetMm: 700, widthMm: 300, optionId: null, led: false, bottomMm: 900, heightMm: 600 },
          ],
          mirror: { wall: "BACK", offsetMm: 200, widthMm: 600, bottomMm: 1000, heightMm: 900 },
          extraMirrors: [{ wall: "LEFT", offsetMm: 1050, widthMm: 300, bottomMm: 1000, heightMm: 900 }],
          ceiling: { lights: null, frameOptionId: null, dropMm: 150 },
        },
        { elevatorType: "HOME" },
      ),
      "LEFT",
    );
    const rects = sheet.prims.filter((p): p is Extract<Prim, { t: "rect" }> => p.t === "rect" && p.layer === "FIXTURES");
    expect(rects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ x: 100, y: 100, w: 300, h: 2180 }),
        expect.objectContaining({ x: 700, y: 900, w: 300, h: 600 }),
        expect.objectContaining({ x: 1050, y: 1000, w: 300, h: 900 }),
      ]),
    );
    expect(tagged(sheet.prims, "ceiling-drop")).toEqual([expect.objectContaining({ y1: 2150, y2: 2150, dash: true })]);
    const front = elevationSheet(
      input({ carDoor: { style: "PLAIN", vision: { widthMm: 150, heightMm: 600, bottomMm: 1000 }, frameOptionId: null } }, { elevatorType: "HOME" }),
      "FRONT",
    );
    // A centre-opening door: one window per leaf.
    const windows = front.prims.filter((p) => p.t === "rect" && p.layer === "DOORS" && p.ref === "d1" && p.y === 1000);
    expect(windows).toHaveLength(2);
    // A car without its own leaves shows none.
    const passenger = elevationSheet(input({ carDoor: { style: "PLAIN", vision: { widthMm: 150, heightMm: 600, bottomMm: 1000 }, frameOptionId: null } }), "FRONT");
    expect(passenger.prims.filter((p) => p.t === "rect" && p.layer === "DOORS" && p.y === 1000)).toHaveLength(0);
  });

  it("marks the floor border and a runner in the plan", () => {
    const plan = planSheet(input({ floor: { borderMm: 100, borderOptionId: null, pattern: "RUNNER", sillOptionId: null } }));
    expect(tagged(plan.prims, "floor-border")).toHaveLength(4);
    expect(tagged(plan.prims, "floor-runner")).toHaveLength(2);
  });

  it("draws nothing new for an older layout", () => {
    const before = elevationSheet(input(), "FRONT").prims.length;
    expect(elevationSheet(input({ featurePanels: [] }), "FRONT").prims.length).toBe(before);
  });
});

describe("landing elevation", () => {
  const landing = { frame: "PORTAL" as const, frameOptionId: null, lop: { style: "TOUCH" as const, side: "LEFT" as const, heightMm: 1000 }, indicator: "DISPLAY" as const, wallOptionId: null };

  it("draws the frame, the call station on its side and the display, with dimensions", () => {
    const sheet = landingSheet(input({ landing }));
    expect(sheet.title).toBe("Landing elevation");
    const frame = tagged(sheet.prims, "landing-frame");
    // Portal: the architrave plus its header cornice.
    expect(frame).toHaveLength(2);
    expect(frame[0]).toMatchObject({ x: -100, w: 1300, h: 2100 + 320 });
    const lop = tagged(sheet.prims, "landing-lop").find((p) => p.t === "rect") as Extract<Prim, { t: "rect" }>;
    expect(lop.x + lop.w / 2).toBe(150 - 250 - 160);
    expect(tagged(sheet.prims, "landing-indicator")).toHaveLength(1);
    expect(sheet.prims.some((p) => p.t === "text" && p.text === "1300")).toBe(true);
  });

  it("mirrors the landing for a door on the back wall (seen from the lobby)", () => {
    const sheet = landingSheet(input({ landing: { ...landing, frame: "NARROW" } }, { doors: [{ id: "b", wall: "BACK", offsetMm: 100, widthMm: 800, heightMm: 2100 }] }));
    const opening = sheet.prims.find((p) => p.t === "rect" && p.ref === "b") as Extract<Prim, { t: "rect" }>;
    expect(opening.x).toBe(1100 - 100 - 800);
  });

  it("is empty without a landing, and joins the combined sheet only when set", () => {
    expect(landingSheet(input()).prims).toEqual([]);
    const caption = (s: ReturnType<typeof combinedSheet>) => s.prims.filter((p) => p.t === "text" && p.text === "LANDING");
    expect(caption(combinedSheet(input(), { name: "n", type: "t", date: "d" }))).toHaveLength(0);
    expect(caption(combinedSheet(input({ landing }), { name: "n", type: "t", date: "d" }))).toHaveLength(1);
  });
});
