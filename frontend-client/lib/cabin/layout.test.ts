import { describe, expect, it } from "vitest";
import {
  autoFixLayout,
  freeRuns,
  handrailRuns,
  HANDRAIL_RECOMMENDED_MM,
  normalizeLayout,
  recommendedLayout,
  validateLayout,
  type CabinLayout,
  type LayoutContext,
} from "./layout";

const dims = { widthMm: 1100, depthMm: 1400, heightMm: 2300 };
const ctx = (over: Partial<LayoutContext> = {}): LayoutContext => ({
  dimensions: dims,
  doors: [{ id: "d", wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 2100 }],
  cop: { wall: "RIGHT", offsetMm: 100 },
  hasMirror: true,
  hasHandrail: true,
  ...over,
});
const codes = (layout: CabinLayout, c = ctx()) => validateLayout(layout, c).map((i) => i.code);

describe("recommendedLayout", () => {
  it("puts the handrail and mirror on the back wall of a front-door car, at 900 mm", () => {
    const l = recommendedLayout(ctx());
    expect(l.handrail).toEqual({ walls: ["BACK"], heightMm: HANDRAIL_RECOMMENDED_MM });
    expect(l.mirror?.wall).toBe("BACK");
    expect(codes(l)).toEqual([]);
  });

  it("uses a side wall when the back wall has a door, and nothing when not chosen", () => {
    const through = ctx({ doors: [...ctx().doors, { id: "b", wall: "BACK", offsetMm: 150, widthMm: 800, heightMm: 2100 }] });
    expect(recommendedLayout(through).handrail.walls).toEqual(["LEFT"]);
    const bare = recommendedLayout(ctx({ hasMirror: false, hasHandrail: false }));
    expect(bare.handrail.walls).toEqual([]);
    expect(bare.mirror).toBeNull();
  });
});

describe("freeRuns", () => {
  it("cuts a door opening (with clearance) out of the wall", () => {
    // front wall 1100 long, door 150–950: after 80 mm clearance nothing wide is left either side
    expect(freeRuns("FRONT", [850, 950], ctx()).every(([a, b]) => b - a < 150)).toBe(true);
  });

  it("cuts the control panel only where its height band is", () => {
    const low = freeRuns("RIGHT", [100, 200], ctx());
    const mid = freeRuns("RIGHT", [900, 1000], ctx());
    expect(low).toEqual([[80, 1320]]);
    expect(mid.length).toBe(1);
    expect(mid[0][0]).toBeGreaterThanOrEqual(100 + 300);
  });
});

describe("validateLayout", () => {
  const base = recommendedLayout(ctx());

  it("flags a handrail height outside 850–1100 and offers 900", () => {
    const issues = validateLayout({ ...base, handrail: { walls: ["BACK"], heightMm: 700 } }, ctx());
    expect(issues[0]).toMatchObject({ level: "warning", code: "HANDRAIL_HEIGHT", fix: { handrail: { heightMm: 900 } } });
  });

  it("refuses a handrail on a wall a door fills, and the fix removes it", () => {
    const l = { ...base, handrail: { walls: ["BACK", "FRONT"] as CabinLayout["handrail"]["walls"], heightMm: 900 } };
    const issue = validateLayout(l, ctx()).find((i) => i.code === "HANDRAIL_NO_ROOM")!;
    expect(issue.level).toBe("error");
    expect(issue.fix?.handrail?.walls).toEqual(["BACK"]);
  });

  it("refuses a mirror over a door and moves it to a free wall", () => {
    const l = { ...base, mirror: { wall: "FRONT" as const, offsetMm: 100, widthMm: 900, bottomMm: 900, heightMm: 1000 } };
    const issue = validateLayout(l, ctx()).find((i) => i.code === "MIRROR_OVER_DOOR")!;
    expect(issue.level).toBe("error");
    expect(issue.fix?.mirror?.wall).toBe("BACK");
  });

  it("refuses a mirror over the control panel", () => {
    const l = { ...base, mirror: { wall: "RIGHT" as const, offsetMm: 0, widthMm: 900, bottomMm: 900, heightMm: 1000 } };
    expect(codes(l)).toContain("MIRROR_OVER_COP");
  });

  it("refuses a feature panel across a door or the panel, and a mirror over the feature panel", () => {
    const fp = { wall: "FRONT" as const, offsetMm: 0, widthMm: 600, optionId: null, led: true };
    expect(codes({ ...base, featurePanel: fp })).toContain("PANEL_OVER_DOOR");
    const onBack = { ...fp, wall: "BACK" as const, offsetMm: 250, widthMm: 600 };
    expect(codes({ ...base, featurePanel: onBack })).toContain("MIRROR_OVER_PANEL");
  });

  it("moves a mirror off a door without landing it on the feature panel", () => {
    const fp = { wall: "BACK" as const, offsetMm: 250, widthMm: 600, optionId: null, led: true };
    const l = { ...base, featurePanel: fp, mirror: { wall: "FRONT" as const, offsetMm: 100, widthMm: 700, bottomMm: 960, heightMm: 1000 } };
    const fix = validateLayout(l, ctx()).find((i) => i.code === "MIRROR_OVER_DOOR")!.fix!;
    const after = normalizeLayout({ ...l, ...fix }, dims);
    expect(validateLayout(after, ctx()).filter((i) => i.level === "error")).toEqual([]);
  });

  it("warns about a placed mirror nobody chose, and a mirror behind the rail", () => {
    expect(codes(base, ctx({ hasMirror: false }))).toContain("MIRROR_NOT_CHOSEN");
    const low = { ...base, mirror: { ...base.mirror!, bottomMm: 500 } };
    expect(codes(low)).toContain("MIRROR_BEHIND_RAIL");
  });
});

describe("autoFixLayout / normalizeLayout / handrailRuns", () => {
  it("fixes everything fixable", () => {
    const broken: CabinLayout = {
      handrail: { walls: ["FRONT", "BACK"], heightMm: 1300 },
      mirror: { wall: "FRONT", offsetMm: 0, widthMm: 900, bottomMm: 900, heightMm: 1000 },
      featurePanel: { wall: "RIGHT", offsetMm: 0, widthMm: 500, optionId: null, led: false },
      skirtingMm: 240,
    };
    const fixed = autoFixLayout(broken, ctx());
    expect(validateLayout(fixed, ctx()).filter((i) => i.level === "error")).toEqual([]);
    expect(fixed.handrail).toEqual({ walls: ["BACK"], heightMm: 900 });
    expect(fixed.skirtingMm).toBe(100);
  });

  it("clamps sizes into the wall and drops duplicate walls", () => {
    const n = normalizeLayout(
      { handrail: { walls: ["BACK", "BACK"], heightMm: 5000 }, mirror: { wall: "BACK", offsetMm: 5000, widthMm: 9000, bottomMm: 3000, heightMm: 3000 }, featurePanel: null, skirtingMm: -5 },
      dims,
    );
    expect(n.handrail).toEqual({ walls: ["BACK"], heightMm: 1300 });
    expect(n.mirror).toEqual({ wall: "BACK", offsetMm: 0, widthMm: 1100, bottomMm: 0, heightMm: 2300 });
    expect(n.skirtingMm).toBe(0);
  });

  it("splits a handrail around the control panel on its wall", () => {
    const runs = handrailRuns("RIGHT", recommendedLayout(ctx()), ctx());
    expect(runs.length).toBe(1);
    expect(runs[0][0]).toBeGreaterThan(400);
  });
});
