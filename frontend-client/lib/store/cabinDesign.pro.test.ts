import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api/client", () => ({
  apiClient: { quoteCabin: vi.fn(), getElevatorTypes: vi.fn(), getCabinCatalog: vi.fn() },
}));
const { useCabinDesignStore: store } = await import("./cabinDesign.store");

/** Design control v2 store actions: each is one undo step, and an older design loads into the new shape. */
const group = (id: string, slot: string, options: string[], isRequired = false) => ({
  id,
  code: id,
  name: id,
  renderSlot: slot,
  selectionMode: "SINGLE",
  isRequired,
  pricingBasis: "FLAT",
  sortOrder: 0,
  options: options.map((o, i) => ({ id: o, groupId: id, code: o.toUpperCase(), name: o, sortOrder: i })),
});
const catalog = {
  groups: [
    group("w", "WALL", ["steel", "wood", "gold"], true),
    group("f", "FLOOR", ["marble", "granite"], true),
    group("m", "MIRROR", ["half"]),
    group("h", "HANDRAIL", ["rail"]),
  ],
};
const s = () => store.getState();

beforeEach(() => {
  vi.useFakeTimers();
  s().reset();
  store.setState({
    catalog: catalog as never,
    selections: { w: ["steel"], f: ["marble"], m: ["half"], h: ["rail"] },
    doors: [{ id: "front", wall: "FRONT", widthMm: 800, offsetMm: 150, heightMm: 2100, opening: "CENTER" }],
    dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
    cop: { wall: "RIGHT", offsetMm: 100 },
  });
});
afterEach(() => {
  s().reset();
  vi.useRealTimers();
});

describe("wall panelisation and mid-rail", () => {
  it("sets panels as one undo step, keeps the fixtures following the recommendation, and undo clears it", () => {
    s().setWallPanels("BACK", { count: 3, widthMm: null, joint: "STEEL_STRIP", jointOptionId: "gold" });
    expect(s().layoutPlaced).toBe(false);
    expect(s().effectiveLayout().walls?.BACK?.panels).toEqual({ count: 3, widthMm: null, joint: "STEEL_STRIP", jointOptionId: "gold" });
    expect(s().buildInput().layout?.walls?.BACK?.panels?.count).toBe(3);
    s().undo();
    expect(s().layout).toBeNull();
    s().redo();
    expect(s().layout?.walls?.BACK?.panels?.joint).toBe("STEEL_STRIP");
  });

  it("derives the count from a panel width, and dropping both parts drops the wall", () => {
    s().setWallPanels("LEFT", { count: 1, widthMm: 450, joint: "FLUSH", jointOptionId: null });
    expect(s().effectiveLayout().walls?.LEFT?.panels?.count).toBe(4);
    s().setWallRail("LEFT", { heightMm: 1000, sizeMm: 80, optionId: null });
    s().setWallPanels("LEFT", null);
    expect(s().effectiveLayout().walls?.LEFT?.rail).toBeTruthy();
    s().setWallRail("LEFT", null);
    expect(s().layout).toBeNull();
  });

  it("copies panels and rail to every wall with «apply to all»", () => {
    s().setWallPanels("BACK", { count: 4, widthMm: null, joint: "V_GROOVE", jointOptionId: null });
    s().setWallRail("BACK", { heightMm: 1100, sizeMm: 60, optionId: "gold" });
    s().applyWallToAll("BACK");
    for (const w of ["FRONT", "LEFT", "RIGHT"] as const) {
      expect(s().effectiveLayout().walls?.[w]?.panels?.count).toBe(4);
      expect(s().effectiveLayout().walls?.[w]?.rail?.optionId).toBe("gold");
    }
  });
});

describe("feature panels", () => {
  it("adds up to four, each one undo step, and removes one", () => {
    for (let i = 0; i < 4; i++) expect(s().addFeaturePanel()).toBe(true);
    expect(s().addFeaturePanel()).toBe(false);
    const panels = s().effectiveLayout().featurePanels!;
    expect(panels).toHaveLength(4);
    expect(s().effectiveLayout().featurePanel).toBeNull();
    expect(s().layoutPlaced).toBe(true);
    s().removeFeaturePanel(0);
    expect(s().effectiveLayout().featurePanels).toHaveLength(3);
    s().undo();
    expect(s().effectiveLayout().featurePanels).toHaveLength(4);
  });

  it("patches one panel; a drag streams without history", () => {
    s().addFeaturePanel();
    const before = s().past.length;
    s().checkpoint();
    s().updateFeaturePanel(0, { offsetMm: 200 }, { checkpoint: false });
    s().updateFeaturePanel(0, { offsetMm: 260 }, { checkpoint: false });
    expect(s().past.length).toBe(before + 1);
    expect(s().effectiveLayout().featurePanels![0].offsetMm).toBe(260);
    s().updateFeaturePanel(0, { bottomMm: 900, heightMm: 800, ledEdges: { top: true, bottom: false, sides: false } });
    expect(s().effectiveLayout().featurePanels![0]).toMatchObject({ bottomMm: 900, heightMm: 800, led: true });
  });

  it("loads an older design's single panel into the list", () => {
    s().loadDesign({
      widthMm: 1100,
      depthMm: 1400,
      heightMm: 2300,
      doorPlacements: [{ wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 2100 }],
      optionIds: ["steel", "marble", "half", "rail"],
      layout: {
        handrail: { walls: ["BACK"], heightMm: 900 },
        mirror: null,
        featurePanel: { wall: "LEFT", offsetMm: 300, widthMm: 500, optionId: "wood", led: true },
        skirtingMm: 100,
      },
    });
    const l = s().effectiveLayout();
    expect(l.featurePanel).toBeNull();
    expect(l.featurePanels).toEqual([{ wall: "LEFT", offsetMm: 300, widthMm: 500, optionId: "wood", led: true }]);
    expect(s().buildInput().layout?.featurePanels).toHaveLength(1);
  });
});

describe("mirrors", () => {
  it("adds a second mirror opposite the first, and drops it with the mirror option", () => {
    expect(s().addMirror()).toBe(true);
    expect(s().addMirror()).toBe(false);
    const l = s().effectiveLayout();
    expect(l.extraMirrors).toHaveLength(1);
    expect(l.extraMirrors![0].wall).not.toBe(l.mirror!.wall);
    expect(s().layoutIssues().filter((i) => i.level === "error")).toEqual([]);
    store.setState({ selections: { ...s().selections, m: [] } });
    expect(s().effectiveLayout().extraMirrors).toEqual([]);
  });

  it("a shape is a design choice; full height re-shapes every mirror (one undo step)", () => {
    s().setMirrorStyle({ shape: "ARCH", frame: "BRONZE" });
    expect(s().layoutPlaced).toBe(false);
    expect(s().effectiveLayout().mirrorStyle).toMatchObject({ shape: "ARCH", frame: "BRONZE", tint: "CLEAR" });
    s().setMirrorStyle({ shape: "FULL_HEIGHT" });
    const m = s().effectiveLayout().mirror!;
    expect(m.bottomMm).toBe(100);
    expect(m.bottomMm + m.heightMm).toBe(2250);
    s().undo();
    expect(s().effectiveLayout().mirrorStyle?.shape).toBe("ARCH");
    expect(s().effectiveLayout().mirror!.bottomMm).toBeGreaterThan(900);
  });
});

describe("styles and specs", () => {
  it("merges each spec over its default, and null clears it", () => {
    s().setHandrailStyle({ profile: "DOUBLE_TUBE" });
    expect(s().effectiveLayout().handrailStyle).toMatchObject({ profile: "DOUBLE_TUBE", diameterMm: 40, ends: "RETURN_TO_WALL" });
    s().setCeilingSpec({ dropMm: 100 });
    s().setFloorSpec({ pattern: "CHECKER", borderOptionId: "granite" });
    s().setCarDoorSpec({ style: "PATTERN" });
    s().setCornerSpec({ profile: "STEEL_ANGLE" });
    s().setLandingSpec({ frame: "PORTAL", lop: { side: "LEFT" } });
    const l = s().effectiveLayout();
    expect(l.ceiling).toEqual({ lights: null, frameOptionId: null, dropMm: 100 });
    expect(l.floor).toMatchObject({ pattern: "CHECKER", borderOptionId: "granite", borderMm: 100 });
    expect(l.carDoor?.style).toBe("PATTERN");
    expect(l.corners?.profile).toBe("STEEL_ANGLE");
    expect(l.landing).toMatchObject({ frame: "PORTAL", lop: { style: "BUTTONS", side: "LEFT", heightMm: 1000 } });
    // A wall finish as the floor border is flagged (it must be a floor finish).
    s().setFloorSpec({ borderOptionId: "wood" });
    expect(s().layoutIssues().map((i) => i.code)).toContain("FLOOR_BORDER_FINISH_UNKNOWN");
    s().setLandingSpec(null);
    expect(s().effectiveLayout().landing).toBeNull();
    // Each change was its own undo step.
    s().undo();
    expect(s().effectiveLayout().landing?.frame).toBe("PORTAL");
  });

  it("keeps the v2 choices across a reload (persisted with the design)", () => {
    s().setLandingSpec({ frame: "WIDE" });
    const persisted = store.persist.getOptions().partialize!(s()) as { layout: { landing?: { frame: string } } | null };
    expect(persisted.layout?.landing?.frame).toBe("WIDE");
  });
});
