import { describe, expect, it } from "vitest";
import {
  ACCESSIBLE_DOOR_MM,
  carSize,
  checkCompliance,
  complianceSummary,
  copCornerDistance,
  copCornerFix,
  entranceWall,
  fixCompliance,
  isThroughCar,
  lrv,
  wheelchairCanTurn,
  type ComplianceInput,
  type ComplianceRuleId,
} from "./compliance";
import type { DoorPlacement } from "./geometry";
import { recommendedLayout, type CabinLayout } from "./layout";

const LIMITS = {
  minWidthMm: 800,
  maxWidthMm: 2500,
  minDepthMm: 800,
  maxDepthMm: 2700,
  minHeightMm: 2000,
  maxHeightMm: 2700,
  maxDoors: 2,
  minDoorWidthMm: 600,
  maxDoorWidthMm: 1400,
  minDoorHeightMm: 1900,
  maxDoorHeightMm: 2400,
};

const door = (over: Partial<DoorPlacement> = {}): DoorPlacement => ({ id: "d1", wall: "FRONT", offsetMm: 150, widthMm: 900, heightMm: 2100, ...over });

/** A design that passes everything. */
function good(over: Partial<ComplianceInput> = {}): ComplianceInput {
  const dimensions = over.dimensions ?? { widthMm: 1100, depthMm: 1400, heightMm: 2300 };
  const doors = over.doors ?? [door({ widthMm: 800 })];
  const cop = over.cop === undefined ? { wall: "RIGHT" as const, offsetMm: 600 } : over.cop;
  const layout: CabinLayout = over.layout ?? {
    handrail: { walls: ["LEFT"], heightMm: 900 },
    mirror: { wall: "BACK", offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1050 },
    featurePanel: null,
    skirtingMm: 100,
    cop: { buttons: "ROUND", display: "LCD", braille: true },
  };
  return {
    elevatorType: "PASSENGER",
    dimensions,
    doors,
    cop,
    layout,
    ratedLoadKg: null,
    accessible: false,
    hasHandrail: true,
    hasMirror: true,
    limits: LIMITS,
    floorHex: "#1e1e1e",
    wallHex: "#f3f3f1",
    handrailOptionId: "rail-1",
    mirrorOptionId: "mirror-1",
    ...over,
  };
}

const status = (input: ComplianceInput, id: ComplianceRuleId) => checkCompliance(input).find((c) => c.id === id)!;

describe("geometry helpers", () => {
  it("measures the car from its entrance", () => {
    expect(entranceWall([door({ wall: "LEFT" })])).toBe("LEFT");
    expect(carSize({ widthMm: 1100, depthMm: 1400, heightMm: 2300 }, [door()])).toEqual({ widthMm: 1100, depthMm: 1400 });
    expect(carSize({ widthMm: 1100, depthMm: 1400, heightMm: 2300 }, [door({ wall: "LEFT" })])).toEqual({ widthMm: 1400, depthMm: 1100 });
  });

  it("knows when a wheelchair can turn and when a car is a through car", () => {
    expect(wheelchairCanTurn({ widthMm: 1100, depthMm: 1400, heightMm: 2300 }, [door()])).toBe(false);
    expect(wheelchairCanTurn({ widthMm: 1600, depthMm: 1500, heightMm: 2300 }, [door()])).toBe(true);
    expect(wheelchairCanTurn({ widthMm: 2000, depthMm: 1400, heightMm: 2300 }, [door()])).toBe(true);
    expect(isThroughCar([door(), door({ id: "d2", wall: "BACK" })])).toBe(true);
    expect(isThroughCar([door(), door({ id: "d2", wall: "LEFT" })])).toBe(false);
  });

  it("panel corner distance is the gap to the nearer corner", () => {
    const dims = { widthMm: 1100, depthMm: 1400, heightMm: 2300 };
    expect(copCornerDistance({ wall: "RIGHT", offsetMm: 50 }, dims)).toBe(50);
    expect(copCornerDistance({ wall: "RIGHT", offsetMm: 1050 }, dims)).toBe(50);
    expect(copCornerDistance({ wall: "RIGHT", offsetMm: 600 }, dims)).toBe(500);
  });

  it("LRV is the luminance as a percentage", () => {
    expect(lrv("#ffffff")).toBe(100);
    expect(lrv("#000000")).toBe(0);
  });
});

describe("checkCompliance", () => {
  it("a good design passes everything (the COP height rule is always a manual check)", () => {
    const checks = checkCompliance(good());
    for (const c of checks) expect(c.status === "pass" || c.id === "COP_HEIGHT").toBe(true);
    expect(status(good(), "COP_HEIGHT").status).toBe("info");
    expect(checks.every((c) => c.title.ar && c.title.en && c.detail.ar && c.detail.en)).toBe(true);
  });

  it("lists EN 81-20 first, then every EN 81-70 rule", () => {
    const ids = checkCompliance(good()).map((c) => c.id);
    expect(ids).toEqual([
      "LOAD_AREA",
      "DOOR_HEADROOM",
      "DOOR_CLEAR_WIDTH",
      "CAR_SIZE",
      "HANDRAIL_SIDE",
      "COP_HEIGHT",
      "COP_CORNER",
      "COP_TACTILE",
      "MIRROR_TURN",
      "FLOOR_CONTRAST",
    ]);
  });

  it("EN 81-70 rules warn by default and fail when the lift must be accessible", () => {
    const bad = good({ doors: [door({ widthMm: 700 })] });
    expect(status(bad, "DOOR_CLEAR_WIDTH").status).toBe("warn");
    expect(status({ ...bad, accessible: true }, "DOOR_CLEAR_WIDTH").status).toBe("fail");
    expect(status(bad, "DOOR_CLEAR_WIDTH").detail.ar).toContain(String(ACCESSIBLE_DOOR_MM));
  });

  it("car size: 1100 × 1400 from the entrance", () => {
    expect(status(good({ dimensions: { widthMm: 1000, depthMm: 1400, heightMm: 2300 } }), "CAR_SIZE").status).toBe("warn");
    expect(status(good({ dimensions: { widthMm: 1100, depthMm: 1300, heightMm: 2300 } }), "CAR_SIZE").status).toBe("warn");
    // A side entrance swaps width and depth.
    const side = good({ dimensions: { widthMm: 1400, depthMm: 1100, heightMm: 2300 }, doors: [door({ wall: "LEFT", offsetMm: 100 })], cop: null });
    expect(status(side, "CAR_SIZE").status).toBe("pass");
  });

  it("handrail: needed on a side wall at 900 ± 25 mm", () => {
    expect(status(good({ hasHandrail: false, layout: { ...good().layout, handrail: { walls: [], heightMm: 900 } } }), "HANDRAIL_SIDE").status).toBe("warn");
    expect(status(good({ layout: { ...good().layout, handrail: { walls: ["BACK"], heightMm: 900 } } }), "HANDRAIL_SIDE").status).toBe("warn");
    expect(status(good({ layout: { ...good().layout, handrail: { walls: ["LEFT"], heightMm: 950 } } }), "HANDRAIL_SIDE").status).toBe("warn");
    expect(status(good({ layout: { ...good().layout, handrail: { walls: ["LEFT"], heightMm: 925 } } }), "HANDRAIL_SIDE").status).toBe("pass");
    expect(status(good({ layout: { ...good().layout, handrail: { walls: ["LEFT"], heightMm: 875 } } }), "HANDRAIL_SIDE").status).toBe("pass");
  });

  it("panel at least 400 mm from a corner; no panel is only informative", () => {
    expect(status(good({ cop: { wall: "RIGHT", offsetMm: 50 } }), "COP_CORNER").status).toBe("warn");
    expect(status(good({ cop: { wall: "RIGHT", offsetMm: 400 } }), "COP_CORNER").status).toBe("pass");
    expect(status(good({ cop: null }), "COP_CORNER").status).toBe("info");
  });

  it("tactile/Braille buttons", () => {
    const noBraille = good({ layout: { ...good().layout, cop: { buttons: "ROUND", display: "LCD", braille: false } } });
    expect(status(noBraille, "COP_TACTILE").status).toBe("warn");
    expect(status({ ...noBraille, accessible: true }, "COP_TACTILE").status).toBe("fail");
    expect(status(good({ layout: { ...good().layout, cop: null } }), "COP_TACTILE").status).toBe("warn");
  });

  it("mirror facing the door only when a wheelchair cannot turn and the car is not a through car", () => {
    const noMirror = good({ hasMirror: false, layout: { ...good().layout, mirror: null } });
    expect(status(noMirror, "MIRROR_TURN").status).toBe("warn");
    const sideMirror = good({ layout: { ...good().layout, mirror: { ...good().layout.mirror!, wall: "LEFT" } } });
    expect(status(sideMirror, "MIRROR_TURN").status).toBe("warn");
    const big = { ...noMirror, dimensions: { widthMm: 1600, depthMm: 1600, heightMm: 2300 } };
    expect(status(big, "MIRROR_TURN").status).toBe("pass");
    const through = { ...noMirror, doors: [door(), door({ id: "d2", wall: "BACK" })] };
    expect(status(through, "MIRROR_TURN").status).toBe("pass");
  });

  it("floor-to-wall contrast is advisory (warn even for an accessible lift)", () => {
    const flat = good({ floorHex: "#eeede9", wallHex: "#f3f3f1", accessible: true });
    expect(status(flat, "FLOOR_CONTRAST").status).toBe("warn");
    expect(status(flat, "FLOOR_CONTRAST").fixable).toBe(false);
    expect(status(good({ floorHex: null }), "FLOOR_CONTRAST").status).toBe("info");
  });

  it("EN 81-20: an oversize car for its load fails; headroom over a door", () => {
    const over = good({ dimensions: { widthMm: 2000, depthMm: 1400, heightMm: 2300 }, ratedLoadKg: 630 });
    expect(status(over, "LOAD_AREA").status).toBe("fail");
    expect(status(over, "LOAD_AREA").fixable).toBe(true);
    const freight = { ...over, elevatorType: "FREIGHT" as const };
    expect(status(freight, "LOAD_AREA").status).toBe("warn");
    const tall = good({ doors: [door({ widthMm: 800, heightMm: 2250 })] });
    expect(status(tall, "DOOR_HEADROOM").status).toBe("fail");
  });

  it("summarises statuses for the chips", () => {
    const s = complianceSummary(checkCompliance(good({ doors: [door({ widthMm: 700 })], cop: { wall: "RIGHT", offsetMm: 50 } })));
    expect(s.warn).toBe(2);
    expect(s.info).toBe(1);
    expect(s.pass + s.warn + s.fail + s.info).toBe(10);
  });
});

describe("fixCompliance — «خليها مطابقة»", () => {
  /** Everything wrong at once. */
  function broken(): ComplianceInput {
    const dims = { widthMm: 1000, depthMm: 1250, heightMm: 2300 };
    const doors = [door({ widthMm: 700, heightMm: 2250 })];
    const cop = { wall: "RIGHT" as const, offsetMm: 50 };
    const base = recommendedLayout({ dimensions: dims, doors, cop, hasMirror: false, hasHandrail: false });
    return good({
      dimensions: dims,
      doors,
      cop,
      ratedLoadKg: 1600,
      hasHandrail: false,
      hasMirror: false,
      layout: { ...base, cop: { buttons: "SQUARE", display: "TFT", braille: false } },
      accessible: true,
    });
  }

  it("fixes every fixable rule in one go", () => {
    const input = broken();
    const fix = fixCompliance(input);
    expect(fix.fixed).toEqual(
      expect.arrayContaining(["CAR_SIZE", "DOOR_CLEAR_WIDTH", "DOOR_HEADROOM", "COP_CORNER", "COP_TACTILE", "HANDRAIL_SIDE", "MIRROR_TURN", "LOAD_AREA"]),
    );
    const after = checkCompliance({
      ...input,
      dimensions: fix.dimensions,
      doors: fix.doors,
      cop: fix.cop,
      layout: fix.layout,
      ratedLoadKg: fix.ratedLoadKg,
      hasHandrail: true,
      hasMirror: true,
    });
    expect(after.filter((c) => c.status === "fail")).toEqual([]);
    expect(fix.dimensions).toMatchObject({ widthMm: 1100, depthMm: 1400 });
    expect(fix.doors[0].widthMm).toBe(800);
    expect(fix.doors[0].heightMm).toBe(2200);
    expect(fix.cop && copCornerDistance(fix.cop, fix.dimensions)).toBeGreaterThanOrEqual(400);
    expect(fix.layout.cop?.braille).toBe(true);
    expect(fix.layout.cop?.display).toBe("TFT");
    expect(fix.layout.handrail).toEqual({ walls: ["LEFT"], heightMm: 900 });
    expect(fix.layout.mirror?.wall).toBe("BACK");
    expect(fix.ratedLoadKg).toBeNull();
    expect(fix.selectOptionIds).toEqual(["rail-1", "mirror-1"]);
  });

  it("does nothing for a design that already complies", () => {
    const input = good();
    const fix = fixCompliance(input);
    expect(fix.fixed).toEqual([]);
    expect(fix.dimensions).toEqual(input.dimensions);
    expect(fix.doors).toEqual(input.doors);
    expect(fix.cop).toEqual(input.cop);
    expect(fix.selectOptionIds).toEqual([]);
  });

  it("never grows the car past the lift type's limits", () => {
    const input = good({ dimensions: { widthMm: 900, depthMm: 1000, heightMm: 2300 }, limits: { ...LIMITS, maxWidthMm: 1000, maxDepthMm: 1200 }, cop: null });
    const fix = fixCompliance(input);
    expect(fix.dimensions).toMatchObject({ widthMm: 1000, depthMm: 1200 });
    expect(fix.fixed).not.toContain("CAR_SIZE");
  });

  it("cannot add a handrail or mirror when the catalog has none (and says so)", () => {
    const input = good({ hasHandrail: false, hasMirror: false, handrailOptionId: null, mirrorOptionId: null, layout: { ...good().layout, handrail: { walls: [], heightMm: 900 }, mirror: null } });
    expect(status(input, "HANDRAIL_SIDE").fixable).toBe(false);
    expect(status(input, "MIRROR_TURN").fixable).toBe(false);
    const fix = fixCompliance(input);
    expect(fix.fixed).not.toContain("HANDRAIL_SIDE");
    expect(fix.layout.mirror).toBeNull();
  });

  it("no mirror on a glass wall facing the door", () => {
    const input = good({ hasMirror: false, layout: { ...good().layout, mirror: null, walls: { BACK: { optionId: null, split: null, glass: true } } } });
    expect(status(input, "MIRROR_TURN").fixable).toBe(false);
    expect(fixCompliance(input).layout.mirror).toBeNull();
  });

  it("moves the mirror's feature panel aside when they would share the facing wall", () => {
    const base = good({ hasMirror: false });
    const input = { ...base, layout: { ...base.layout, mirror: null, featurePanel: { wall: "BACK" as const, offsetMm: 100, widthMm: 600, optionId: null, led: false } } };
    const fix = fixCompliance(input);
    expect(fix.layout.mirror?.wall).toBe("BACK");
    expect(fix.layout.featurePanel).toBeNull();
  });

  it("copCornerFix keeps the panel on its wall when it can, else tries the others", () => {
    const dims = { widthMm: 1100, depthMm: 1400, heightMm: 2300 };
    expect(copCornerFix({ wall: "RIGHT", offsetMm: 50 }, [door()], dims)).toEqual({ wall: "RIGHT", offsetMm: 400 });
    expect(copCornerFix({ wall: "RIGHT", offsetMm: 1050 }, [door()], dims)).toEqual({ wall: "RIGHT", offsetMm: 700 });
    // A front wall full of door: the side walls take it.
    const wide = [door({ offsetMm: 100, widthMm: 900 })];
    const moved = copCornerFix({ wall: "FRONT", offsetMm: 0 }, wide, dims);
    expect(moved?.wall).not.toBe("FRONT");
  });

  it("widens a door only where its wall has room", () => {
    const dims = { widthMm: 1100, depthMm: 1400, heightMm: 2300 };
    const doors = [door({ id: "a", offsetMm: 0, widthMm: 600 }), door({ id: "b", offsetMm: 700, widthMm: 400 })];
    const fix = fixCompliance(good({ dimensions: dims, doors, cop: null }));
    expect(fix.doors.find((d) => d.id === "a")!.widthMm).toBe(600);
  });
});
