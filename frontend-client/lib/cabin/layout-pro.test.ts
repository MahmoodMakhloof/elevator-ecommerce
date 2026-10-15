import { describe, expect, it } from "vitest";
import {
  autoFixLayout,
  DESIGN_KEYS,
  designFieldsOf,
  hasDesignChoices,
  normalizeLayout,
  PLACEMENT_KEYS,
  validateLayout,
  type CabinLayout,
  type LayoutContext,
} from "./layout";
import {
  clipToRect,
  featurePanelsOf,
  floorAccentTiles,
  handrailSegments,
  handrailWrapCorners,
  maxCeilingDrop,
  mirrorsOf,
  normalizePanels,
  panelCount,
  seamOffsets,
  visionMaxTop,
  visionMaxWidth,
  wrappedEnds,
} from "./layout-pro";

const dims = { widthMm: 1100, depthMm: 1400, heightMm: 2300 };
const ctx = (over: Partial<LayoutContext> = {}): LayoutContext => ({
  dimensions: dims,
  doors: [{ id: "d", wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 2100 }],
  cop: { wall: "RIGHT", offsetMm: 100 },
  hasMirror: true,
  hasHandrail: true,
  ...over,
});
const base: CabinLayout = {
  handrail: { walls: ["BACK"], heightMm: 900 },
  mirror: { wall: "BACK", offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1000 },
  featurePanel: null,
  skirtingMm: 100,
};
const codes = (layout: CabinLayout, c = ctx()) => validateLayout(layout, c).map((i) => i.code);
const issue = (layout: CabinLayout, code: string, c = ctx()) => validateLayout(layout, c).find((i) => i.code === code);
const errors = (layout: CabinLayout, c = ctx()) => validateLayout(layout, c).filter((i) => i.level === "error");

describe("v2 keys", () => {
  it("adds the design and placement keys; an old layout carries none of them", () => {
    expect(DESIGN_KEYS).toEqual(expect.arrayContaining(["mirrorStyle", "handrailStyle", "ceiling", "floor", "carDoor", "corners", "landing"]));
    expect(PLACEMENT_KEYS).toEqual(expect.arrayContaining(["featurePanels", "extraMirrors"]));
    expect(designFieldsOf(base)).toEqual({});
    expect(hasDesignChoices(base)).toBe(false);
    expect(hasDesignChoices({ ...base, landing: { frame: "WIDE", frameOptionId: null, lop: { style: "BUTTONS", side: "RIGHT", heightMm: 1000 }, indicator: "NONE", wallOptionId: null } })).toBe(true);
  });

  it("normalises an old layout to itself (no v2 fields appear)", () => {
    const n = normalizeLayout(base, dims);
    expect(Object.keys(n).sort()).toEqual(["featurePanel", "handrail", "mirror", "skirtingMm"]);
  });
});

describe("feature panels: migration from the single panel", () => {
  const fp = { wall: "BACK" as const, offsetMm: 250, widthMm: 400, optionId: null, led: true };

  it("reads the legacy single panel and writes the array", () => {
    expect(featurePanelsOf({ ...base, featurePanel: fp })).toEqual([fp]);
    const n = normalizeLayout({ ...base, mirror: null, featurePanel: fp }, dims);
    expect(n.featurePanel).toBeNull();
    expect(n.featurePanels).toEqual([fp]);
    // Normalising again is stable.
    expect(normalizeLayout(n, dims)).toEqual(n);
  });

  it("prefers the array when both are present, and keeps an empty array", () => {
    const other = { ...fp, wall: "LEFT" as const };
    expect(featurePanelsOf({ ...base, featurePanel: fp, featurePanels: [other] })).toEqual([other]);
    expect(normalizeLayout({ ...base, featurePanels: [] }, dims).featurePanels).toEqual([]);
  });

  it("clamps a partial-height panel and keeps LED edges in step with `led`", () => {
    const n = normalizeLayout(
      { ...base, mirror: null, featurePanels: [{ ...fp, bottomMm: -50, heightMm: 9000, led: false, ledEdges: { top: true, bottom: false, sides: false } }] },
      dims,
    );
    expect(n.featurePanels![0]).toMatchObject({ bottomMm: 0, heightMm: 2300, led: true, ledEdges: { top: true, bottom: false, sides: false } });
  });

  it("checks every panel against doors and the control panel; a low band clears the panel", () => {
    const overDoor = { ...fp, wall: "FRONT" as const, offsetMm: 100 };
    const l = { ...base, mirror: null, featurePanels: [fp, overDoor] };
    const err = issue(l, "PANEL_OVER_DOOR")!;
    expect(err.fix?.featurePanels).toHaveLength(2);
    expect(err.fix!.featurePanels![1].wall).not.toBe("FRONT");
    // On the COP wall, a panel band below the COP band (800–1800) is fine; full height is not.
    const cop = { ...fp, wall: "RIGHT" as const, offsetMm: 100 };
    expect(codes({ ...base, mirror: null, featurePanels: [cop] })).toContain("PANEL_OVER_COP");
    expect(codes({ ...base, mirror: null, featurePanels: [{ ...cop, bottomMm: 100, heightMm: 500 }] })).not.toContain("PANEL_OVER_COP");
  });

  it("refuses overlapping panels and more than four", () => {
    const a = { ...fp, wall: "LEFT" as const, offsetMm: 100, widthMm: 400 };
    const b = { ...a, offsetMm: 300 };
    expect(codes({ ...base, featurePanels: [a, b] })).toContain("PANELS_OVERLAP");
    // Stacked bands on the same span do not overlap.
    expect(codes({ ...base, featurePanels: [{ ...a, bottomMm: 100, heightMm: 600 }, { ...b, offsetMm: 100, bottomMm: 1200, heightMm: 600 }] })).not.toContain("PANELS_OVERLAP");
    const five = Array.from({ length: 5 }, (_, i) => ({ ...fp, wall: "LEFT" as const, offsetMm: i * 10, widthMm: 200 }));
    expect(issue({ ...base, featurePanels: five }, "FEATURE_PANELS_MAX")!.fix!.featurePanels).toHaveLength(4);
  });

  it("puts no panel on a glass wall", () => {
    const l: CabinLayout = { ...base, mirror: null, featurePanels: [{ ...fp, wall: "LEFT" }], walls: { LEFT: { optionId: null, split: null, glass: true } } };
    const fix = issue(l, "GLASS_WALL_PANEL")!.fix!;
    expect(fix.featurePanels![0].wall).not.toBe("LEFT");
  });
});

describe("mirrors: a second one and the style", () => {
  const second = { wall: "LEFT" as const, offsetMm: 300, widthMm: 600, bottomMm: 960, heightMm: 1000 };

  it("lists both, and checks the second like the first", () => {
    expect(mirrorsOf({ ...base, extraMirrors: [second] })).toHaveLength(2);
    const onDoor = { ...second, wall: "FRONT" as const, offsetMm: 100 };
    const fix = issue({ ...base, extraMirrors: [onDoor] }, "MIRROR_OVER_DOOR")!.fix!;
    expect(fix.extraMirrors![0].wall).not.toBe("FRONT");
    expect(fix.mirror).toBeUndefined();
  });

  it("refuses two mirrors on top of each other and more than two", () => {
    expect(codes({ ...base, extraMirrors: [{ ...base.mirror!, offsetMm: 400 }] })).toContain("MIRRORS_OVERLAP");
    expect(codes({ ...base, extraMirrors: [second, second] })).toContain("MIRRORS_MAX");
  });

  it("drops both when no mirror is chosen", () => {
    const fix = issue({ ...base, extraMirrors: [second] }, "MIRROR_NOT_CHOSEN", ctx({ hasMirror: false }))!.fix!;
    expect(fix).toEqual({ mirror: null, extraMirrors: [] });
  });

  it("checks a rounded radius, an arch's height and a full-height mirror", () => {
    const style = { shape: "ROUNDED" as const, radiusMm: 600, frame: "NONE" as const, tint: "CLEAR" as const };
    expect(issue({ ...base, mirrorStyle: style }, "MIRROR_RADIUS")!.fix!.mirrorStyle!.radiusMm).toBe(350);
    const arch = issue({ ...base, mirror: { ...base.mirror!, heightMm: 400 }, mirrorStyle: { ...style, shape: "ARCH" } }, "MIRROR_ARCH")!;
    expect(arch.fix!.mirror!.heightMm).toBeGreaterThanOrEqual(700 / 2 + 200);
    const full = issue({ ...base, mirrorStyle: { ...style, shape: "FULL_HEIGHT" } }, "MIRROR_FULL_HEIGHT")!;
    expect(full.level).toBe("warning");
    expect(full.fix!.mirror).toMatchObject({ bottomMm: 100, heightMm: 2150 });
    // A full-height mirror on the rail wall is not "behind the rail".
    expect(codes({ ...base, ...full.fix, mirrorStyle: { ...style, shape: "FULL_HEIGHT" } })).not.toContain("MIRROR_BEHIND_RAIL");
  });
});

describe("walls: panelisation and mid-rail", () => {
  it("derives the count from a panel width and spaces the seams evenly", () => {
    expect(panelCount({ count: 3, widthMm: 400, joint: "FLUSH", jointOptionId: null }, 1100)).toBe(3);
    expect(panelCount({ count: 3, widthMm: 200, joint: "FLUSH", jointOptionId: null }, 2000)).toBe(8);
    expect(seamOffsets({ count: 4, widthMm: null, joint: "FLUSH", jointOptionId: null }, 1100)).toEqual([275, 550, 825]);
    expect(normalizePanels({ count: 99, widthMm: 50, joint: "WAVY" }, 1400)).toEqual({ count: 7, widthMm: 200, joint: "V_GROOVE", jointOptionId: null });
  });

  it("keeps a wall that only has panels or a rail, and clamps the rail into the car", () => {
    const n = normalizeLayout(
      { ...base, walls: { LEFT: { optionId: null, split: null, glass: false, rail: { heightMm: 5000, sizeMm: 999, optionId: "" } } } },
      dims,
    );
    expect(n.walls?.LEFT?.rail).toEqual({ heightMm: 2100, sizeMm: 200, optionId: null });
  });

  it("warns about panels wider than a sheet and fixes the count", () => {
    const l: CabinLayout = { ...base, walls: { LEFT: { optionId: null, split: null, glass: false, panels: { count: 1, widthMm: null, joint: "V_GROOVE", jointOptionId: null } } } };
    const w = issue(l, "PANELS_WIDE")!;
    expect(w.level).toBe("warning");
    expect(w.fix!.walls!.LEFT!.panels!.count).toBe(2);
  });

  it("flags a rail out of range or at the handrail, and panels on glass", () => {
    const rail = (heightMm: number) => ({ ...base, walls: { BACK: { optionId: null, split: null, glass: false, rail: { heightMm, sizeMm: 80, optionId: null } } } });
    expect(issue(rail(100), "RAIL_HEIGHT")!.fix!.walls!.BACK!.rail!.heightMm).toBe(200);
    expect(issue(rail(920), "RAIL_AT_HANDRAIL")!.fix!.walls!.BACK!.rail!.heightMm).toBe(700);
    const glass: CabinLayout = { ...base, mirror: null, walls: { LEFT: { optionId: null, split: null, glass: true, panels: { count: 3, widthMm: null, joint: "FLUSH", jointOptionId: null } } } };
    expect(issue(glass, "PANELS_ON_GLASS")!.fix!.walls!.LEFT!.panels).toBeNull();
  });
});

describe("handrail wrapping round the corners", () => {
  const style = { profile: "ROUND" as const, diameterMm: 40, optionId: null, ends: "RETURN_TO_WALL" as const, wrapCorners: true };
  const c = ctx({ cop: { wall: "FRONT", offsetMm: 960 } });

  it("wraps where two railed walls meet with no door in the corner", () => {
    const l: CabinLayout = { ...base, handrail: { walls: ["BACK", "LEFT"], heightMm: 900 }, handrailStyle: style };
    expect(handrailWrapCorners(l, c)).toEqual(["BACK_LEFT"]);
    expect(wrappedEnds("BACK", l, c)).toEqual({ start: true, end: false });
    expect(wrappedEnds("LEFT", l, c)).toEqual({ start: true, end: false });
    expect(handrailSegments("BACK", l, c)[0][0]).toBe(60);
    expect(handrailSegments("LEFT", l, c)[0][0]).toBe(60);
    // Not wrapped: the runs keep their 80 mm clearance.
    expect(handrailSegments("BACK", { ...l, handrailStyle: { ...style, wrapCorners: false } }, c)[0][0]).toBe(80);
  });

  it("warns when there is no corner to wrap", () => {
    const l: CabinLayout = { ...base, handrailStyle: style };
    expect(issue(l, "HANDRAIL_WRAP")!.fix!.handrailStyle!.wrapCorners).toBe(false);
  });
});

describe("ceiling, floor, car door, landing", () => {
  it("keeps a dropped ceiling clear of the door heads", () => {
    expect(maxCeilingDrop(ctx().doors, 2300)).toBe(150);
    const l: CabinLayout = { ...base, ceiling: { lights: null, frameOptionId: null, dropMm: 250 } };
    expect(issue(l, "CEILING_DROP")!.fix!.ceiling!.dropMm).toBe(150);
    expect(codes({ ...base, ceiling: { lights: null, frameOptionId: null, dropMm: 150 } }, ctx({ dimensions: { ...dims, heightMm: 2100 }, doors: [{ id: "d", wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 1900 }] }))).toContain("CEILING_LOW");
  });

  it("caps the floor border at a quarter of the smaller side", () => {
    const l: CabinLayout = { ...base, floor: { borderMm: 300, borderOptionId: null, pattern: "PLAIN", sillOptionId: null } };
    expect(issue(l, "FLOOR_BORDER", ctx({ dimensions: { ...dims, widthMm: 1000 } }))!.fix!.floor!.borderMm).toBe(250);
  });

  it("fits the vision window inside a leaf and under the door head", () => {
    expect(visionMaxWidth([{ id: "d", wall: "FRONT", offsetMm: 0, widthMm: 900, opening: "SIDE_3" }])).toBe(200);
    expect(visionMaxTop(ctx().doors, 2300)).toBe(1950);
    const l: CabinLayout = { ...base, carDoor: { style: "PLAIN", vision: { widthMm: 500, heightMm: 1200, bottomMm: 1000 }, frameOptionId: null } };
    const fix = issue(l, "VISION_SIZE")!.fix!.carDoor!.vision!;
    expect(fix.widthMm).toBe(300);
    expect(fix.bottomMm + fix.heightMm).toBeLessThanOrEqual(1950);
    expect(errors({ ...base, ...issue(l, "VISION_SIZE")!.fix })).toEqual([]);
  });

  it("asks for a wider frame under a floor display", () => {
    const l: CabinLayout = { ...base, landing: { frame: "NARROW", frameOptionId: null, lop: { style: "TOUCH", side: "LEFT", heightMm: 1000 }, indicator: "DISPLAY", wallOptionId: null } };
    expect(issue(l, "LANDING_DISPLAY_NARROW")!.fix!.landing!.frame).toBe("WIDE");
  });

  it("checks every new finish against its group (wall finishes, the floor border against floor finishes)", () => {
    const c = ctx({ wallOptionIds: ["steel"], floorOptionIds: ["marble"] });
    const l: CabinLayout = {
      ...base,
      walls: { LEFT: { optionId: null, split: null, glass: false, rail: { heightMm: 1000, sizeMm: 80, optionId: "marble" } } },
      floor: { borderMm: 100, borderOptionId: "steel", pattern: "PLAIN", sillOptionId: "steel" },
      landing: { frame: "WIDE", frameOptionId: "steel", lop: { style: "BUTTONS", side: "RIGHT", heightMm: 1000 }, indicator: "NONE", wallOptionId: "nope" },
    };
    expect(codes(l, c)).toEqual(expect.arrayContaining(["RAIL_FINISH_UNKNOWN", "FLOOR_BORDER_FINISH_UNKNOWN", "LANDING_WALL_FINISH_UNKNOWN"]));
    expect(codes(l, c)).not.toContain("SILL_FINISH_UNKNOWN");
    expect(codes(l, c)).not.toContain("LANDING_FRAME_FINISH_UNKNOWN");
  });

  it("auto-fixes a broken v2 layout to no errors", () => {
    const broken: CabinLayout = {
      ...base,
      featurePanels: [{ wall: "FRONT", offsetMm: 0, widthMm: 500, optionId: null, led: false }],
      extraMirrors: [{ wall: "BACK", offsetMm: 300, widthMm: 600, bottomMm: 960, heightMm: 1000 }],
      ceiling: { lights: null, frameOptionId: null, dropMm: 300 },
      floor: { borderMm: 300, borderOptionId: null, pattern: "CHECKER", sillOptionId: null },
      carDoor: { style: "PATTERN", vision: { widthMm: 900, heightMm: 300, bottomMm: 1000 }, frameOptionId: null },
    };
    const fixed = autoFixLayout(broken, ctx());
    expect(errors(fixed)).toEqual([]);
  });
});

describe("floor pattern tiles", () => {
  it("clips a polygon to a rectangle", () => {
    const sorted = (pts: Array<[number, number]>) => [...pts].map(([x, y]) => [x + 0, y + 0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    expect(sorted(clipToRect([[-10, -10], [10, -10], [10, 10], [-10, 10]], 0, 0, 5, 5))).toEqual([[0, 0], [0, 5], [5, 0], [5, 5]]);
    expect(clipToRect([[20, 20], [30, 20], [30, 30]], 0, 0, 5, 5)).toEqual([]);
  });

  it("lays checker squares, diamonds and a runner inside the border", () => {
    const d = { widthMm: 1200, depthMm: 1600 };
    const checker = floorAccentTiles("CHECKER", d, 100);
    for (const t of [...checker, ...floorAccentTiles("DIAGONAL", d, 100)])
      for (const [x, y] of t) {
        expect(x).toBeGreaterThanOrEqual(100);
        expect(x).toBeLessThanOrEqual(1100);
        expect(y).toBeGreaterThanOrEqual(100);
        expect(y).toBeLessThanOrEqual(1500);
      }
    // 1000 × 1400 inside the border in 400 mm tiles: 3 × 4 cells, half of them accents.
    expect(checker).toHaveLength(6);
    expect(floorAccentTiles("RUNNER", d, 100)).toHaveLength(1);
    expect(floorAccentTiles("PLAIN", d, 100)).toEqual([]);
  });
});
