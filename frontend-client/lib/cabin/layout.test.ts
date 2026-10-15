import { describe, expect, it } from "vitest";
import {
  autoFixLayout,
  designFieldsOf,
  DESIGN_KEYS,
  freeRuns,
  glassBlocker,
  glassWalls,
  hasDesignChoices,
  handrailRuns,
  HANDRAIL_RECOMMENDED_MM,
  normalizeLayout,
  recommendedLayout,
  validateLayout,
  wallTreatment,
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

describe("design control v1: per-wall treatment, lighting, control panel, finishes", () => {
  const base = recommendedLayout(ctx());
  const wallIds = ["steel", "wood", "stone"];
  const withOptions = (over: Partial<LayoutContext> = {}) => ctx({ wallOptionIds: wallIds, ...over });
  const issue = (layout: CabinLayout, code: string, c = withOptions()) => validateLayout(layout, c).find((i) => i.code === code);

  it("leaves the new fields unset in the recommendation and keeps an old layout unchanged", () => {
    const l = recommendedLayout(ctx());
    for (const key of DESIGN_KEYS) expect(l).not.toHaveProperty(key);
    expect(normalizeLayout(base, dims)).toEqual(base);
  });

  it("normalizes walls: drops plain treatments and unknown walls, clamps the split band", () => {
    const n = normalizeLayout(
      {
        ...base,
        walls: {
          BACK: { optionId: "wood", split: { heightMm: 50, lowerOptionId: "stone" }, glass: false },
          LEFT: { optionId: null, split: null, glass: false },
          RIGHT: { optionId: "", split: { heightMm: 9000, lowerOptionId: null }, glass: true },
          // @ts-expect-error an unknown wall from an old or tampered payload
          ROOF: { optionId: "wood", split: null, glass: false },
        },
      },
      dims,
    );
    expect(n.walls).toEqual({
      BACK: { optionId: "wood", split: { heightMm: 300, lowerOptionId: "stone" }, glass: false },
      RIGHT: { optionId: null, split: { heightMm: 2000, lowerOptionId: null }, glass: true },
    });
    expect(normalizeLayout({ ...base, walls: { LEFT: { optionId: null, split: null, glass: false } } }, dims)).not.toHaveProperty("walls");
  });

  it("normalizes lighting and control-panel details into their ranges and enums", () => {
    const n = normalizeLayout(
      {
        ...base,
        lighting: { temperature: "PINK" as never, brightness: 5, cove: "yes" as never },
        cop: { buttons: "OVAL" as never, display: "TFT", braille: true },
        doorFinishOptionId: "",
        skirtingOptionId: "steel",
      },
      dims,
    );
    expect(n.lighting).toEqual({ temperature: "NEUTRAL", brightness: 30, cove: false });
    expect(n.cop).toEqual({ buttons: "ROUND", display: "TFT", braille: true });
    expect(n.doorFinishOptionId).toBeNull();
    expect(n.skirtingOptionId).toBe("steel");
    expect(normalizeLayout({ ...base, lighting: null }, dims).lighting).toBeNull();
  });

  it("flags a wall finish that is not an active wall option, and the fix returns it to the main finish", () => {
    const l: CabinLayout = { ...base, walls: { BACK: { optionId: "gone", split: null, glass: false } } };
    const i = issue(l, "WALL_FINISH_UNKNOWN")!;
    expect(i).toMatchObject({ level: "error", element: "WALL", wall: "BACK" });
    expect(i.fix?.walls?.BACK?.optionId).toBeNull();
    // Without the catalog's ids nothing is checked.
    expect(codes(l)).not.toContain("WALL_FINISH_UNKNOWN");
  });

  it("flags an unknown lower-band, door or skirting finish, each with a fix", () => {
    const l: CabinLayout = {
      ...base,
      walls: { LEFT: { optionId: "wood", split: { heightMm: 1000, lowerOptionId: "gone" }, glass: false } },
      doorFinishOptionId: "gone",
      skirtingOptionId: "gone",
    };
    expect(issue(l, "WALL_SPLIT_FINISH_UNKNOWN")?.fix?.walls?.LEFT?.split?.lowerOptionId).toBeNull();
    expect(issue(l, "DOOR_FINISH_UNKNOWN")?.fix).toEqual({ doorFinishOptionId: null });
    expect(issue(l, "SKIRTING_FINISH_UNKNOWN")?.fix).toEqual({ skirtingOptionId: null });
    expect(codes({ ...l, walls: { LEFT: { optionId: "wood", split: { heightMm: 1000, lowerOptionId: "stone" }, glass: false } }, doorFinishOptionId: "steel", skirtingOptionId: null }, withOptions())).toEqual([]);
  });

  it("keeps the two-tone line 300 mm off the floor and the ceiling", () => {
    const low: CabinLayout = { ...base, walls: { BACK: { optionId: null, split: { heightMm: 100, lowerOptionId: null }, glass: false } } };
    expect(issue(low, "WALL_SPLIT_HEIGHT")?.fix?.walls?.BACK?.split?.heightMm).toBe(300);
    const high: CabinLayout = { ...base, walls: { BACK: { optionId: null, split: { heightMm: 2200, lowerOptionId: null }, glass: false } } };
    expect(issue(high, "WALL_SPLIT_HEIGHT")?.fix?.walls?.BACK?.split?.heightMm).toBe(2000);
    const ok: CabinLayout = { ...base, walls: { BACK: { optionId: null, split: { heightMm: 1000, lowerOptionId: null }, glass: false } } };
    expect(codes(ok)).toEqual([]);
  });

  it("refuses glass on a wall with a door, and the fix turns the glass off", () => {
    const l: CabinLayout = { ...base, walls: { FRONT: { optionId: "wood", split: null, glass: true } } };
    const i = issue(l, "GLASS_WALL_DOOR")!;
    expect(i).toMatchObject({ level: "error", wall: "FRONT" });
    expect(i.fix?.walls?.FRONT).toEqual({ optionId: "wood", split: null, glass: false });
  });

  it("refuses glass on the control panel's wall", () => {
    const l: CabinLayout = { ...base, walls: { RIGHT: { optionId: null, split: null, glass: true } } };
    expect(issue(l, "GLASS_WALL_COP")?.fix?.walls?.RIGHT?.glass).toBe(false);
    expect(glassBlocker("RIGHT", ctx())).toBe("cop");
    expect(glassBlocker("FRONT", ctx())).toBe("door");
    expect(glassBlocker("LEFT", ctx())).toBeNull();
  });

  it("refuses a mirror on a glass wall and moves it to a solid wall", () => {
    const l: CabinLayout = { ...base, walls: { BACK: { optionId: null, split: null, glass: true } } };
    expect(l.mirror?.wall).toBe("BACK");
    const i = issue(l, "GLASS_WALL_MIRROR")!;
    expect(i.level).toBe("error");
    expect(i.fix?.mirror?.wall).toBeDefined();
    expect(i.fix?.mirror?.wall).not.toBe("BACK");
    const after = normalizeLayout({ ...l, ...i.fix }, dims);
    expect(validateLayout(after, withOptions()).map((x) => x.code)).not.toContain("GLASS_WALL_MIRROR");
  });

  it("turns the glass off when the mirror has nowhere else to go", () => {
    // Doors on every other wall: no solid doorless wall is left for the mirror.
    const boxed = withOptions({
      doors: (["FRONT", "LEFT", "RIGHT"] as const).map((wall, n) => ({ id: `d${n}`, wall, offsetMm: 150, widthMm: 800, heightMm: 2100 })),
      cop: null,
    });
    const l: CabinLayout = { ...base, walls: { BACK: { optionId: null, split: null, glass: true } } };
    expect(issue(l, "GLASS_WALL_MIRROR", boxed)?.fix?.walls?.BACK?.glass).toBe(false);
  });

  it("refuses a feature panel on a glass wall, and only warns about a handrail there", () => {
    const fp = { wall: "LEFT" as const, offsetMm: 300, widthMm: 600, optionId: null, led: false };
    const l: CabinLayout = {
      ...base,
      featurePanel: fp,
      handrail: { walls: ["LEFT"], heightMm: 900 },
      walls: { LEFT: { optionId: null, split: null, glass: true } },
    };
    const panel = issue(l, "GLASS_WALL_PANEL")!;
    expect(panel.level).toBe("error");
    expect(panel.fix?.featurePanel?.wall).not.toBe("LEFT");
    const rail = issue(l, "GLASS_WALL_HANDRAIL")!;
    expect(rail.level).toBe("warning");
    expect(rail.fix).toBeUndefined();
  });

  it("never recommends fixtures onto a glass wall", () => {
    const l = recommendedLayout(ctx({ avoidWalls: ["BACK"] }));
    expect(l.mirror?.wall).not.toBe("BACK");
    expect(l.handrail.walls).not.toContain("BACK");
  });

  it("flags out-of-range lighting and an unknown panel style, with fixes", () => {
    const l: CabinLayout = { ...base, lighting: { temperature: "WARM", brightness: 150, cove: true } };
    expect(issue(l, "LIGHTING_INVALID")?.fix).toEqual({ lighting: { temperature: "WARM", brightness: 100, cove: true } });
    const bad: CabinLayout = { ...base, cop: { buttons: "OVAL" as never, display: "LCD", braille: true } };
    expect(issue(bad, "COP_DETAILS_INVALID")?.fix).toEqual({ cop: { buttons: "ROUND", display: "LCD", braille: true } });
    expect(codes({ ...base, lighting: { temperature: "COOL", brightness: 30, cove: false }, cop: { buttons: "SQUARE", display: "TFT", braille: false } })).toEqual([]);
  });

  it("autoFix clears every design error", () => {
    const broken: CabinLayout = {
      ...base,
      walls: {
        FRONT: { optionId: "gone", split: null, glass: true },
        BACK: { optionId: null, split: { heightMm: 100, lowerOptionId: "gone" }, glass: true },
      },
      doorFinishOptionId: "gone",
    };
    const fixed = autoFixLayout(broken, withOptions());
    expect(validateLayout(fixed, withOptions()).filter((i) => i.level === "error")).toEqual([]);
  });

  it("reads treatments and glass walls, and tells design choices from placement", () => {
    const l: CabinLayout = { ...base, walls: { LEFT: { optionId: null, split: null, glass: true } }, lighting: null };
    expect(wallTreatment(l, "LEFT").glass).toBe(true);
    expect(wallTreatment(l, "BACK")).toEqual({ optionId: null, split: null, glass: false });
    expect(glassWalls(l)).toEqual(["LEFT"]);
    expect(designFieldsOf(l)).toEqual({ walls: l.walls, lighting: null });
    expect(hasDesignChoices(base)).toBe(false);
    expect(hasDesignChoices({ ...base, lighting: null })).toBe(false);
    expect(hasDesignChoices(l)).toBe(true);
  });
});
