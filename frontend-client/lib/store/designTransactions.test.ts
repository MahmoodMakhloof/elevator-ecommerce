import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/api/client", () => ({
  apiClient: { quoteCabin: vi.fn(() => new Promise(() => {})), getElevatorTypes: vi.fn(), getCabinCatalog: vi.fn() },
}));
const { useCabinDesignStore: store } = await import("./cabinDesign.store");
const { applyComplianceFix, applyDesignTransaction, applyThemeResult, duplicateDesign } = await import("./designTransactions");
const { resolveTheme, resolveSurprise, themeById } = await import("@/lib/cabin/themes");
const { checkCompliance, fixCompliance } = await import("@/lib/cabin/compliance");
import type { CabinCatalog, CabinOptionGroup, CabinRenderSlot } from "@/lib/cabin/types";

function group(id: string, slot: CabinRenderSlot, codes: Array<[string, string, string]>, required = true): CabinOptionGroup {
  return {
    id,
    code: id,
    name: id,
    renderSlot: slot,
    pricingBasis: "FLAT",
    selectionMode: "SINGLE",
    isRequired: required,
    sortOrder: 0,
    options: codes.map(([code, colorHex, category], i) => ({ id: `id-${code}`, groupId: id, code, name: code, sortOrder: i, specs: { colorHex, category } })),
  };
}

const catalog: CabinCatalog = {
  groups: [
    group("w", "WALL", [
      ["STAINLESS_304_BRUSHED", "#c9ced3", "METAL"],
      ["LAMINATE_WHITE_GLOSS", "#f3f3f1", "SOLID"],
      ["WOOD_VENEER_HPL", "#7a4f32", "WOOD"],
    ]),
    group("f", "FLOOR", [
      ["CARRARA_MARBLE", "#eeede9", "STONE"],
      ["FLR_BLACK_GALAXY", "#121212", "STONE"],
    ]),
    group("c", "CEILING", [["FLAT_PANEL_LED", "#f4f6f8", "SOLID"]]),
    group("h", "HANDRAIL", [["ROUND_STAINLESS", "#c9ced3", "METAL"]], false),
    group("m", "MIRROR", [["HALF_BACK_WALL", "#dfe6e8", "METAL"]], false),
  ],
};

beforeEach(() => {
  vi.useFakeTimers();
  store.getState().reset();
  store.setState({
    catalog,
    selections: { w: ["id-STAINLESS_304_BRUSHED"], f: ["id-CARRARA_MARBLE"], c: ["id-FLAT_PANEL_LED"] },
    doors: [{ id: "front", wall: "FRONT", widthMm: 800, offsetMm: 150, heightMm: 2100 }],
    dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
  });
  store.getState().reseatCop();
});
afterEach(() => {
  store.getState().reset();
  vi.useRealTimers();
});

const ctx = () => {
  const s = store.getState();
  return { catalog, selections: s.selections, doors: s.doors, cop: s.cop };
};

describe("applying a theme", () => {
  it("changes walls, floor, layout and lighting as ONE undo step", () => {
    const before = JSON.stringify([store.getState().selections, store.getState().layout]);
    const result = resolveTheme(themeById("modernWhite")!, ctx());
    expect(applyThemeResult(result)).toBe(true);
    const s = store.getState();
    expect(s.past).toHaveLength(1);
    expect(s.selections.w).toEqual(["id-LAMINATE_WHITE_GLOSS"]);
    expect(s.selections.m).toEqual(["id-HALF_BACK_WALL"]);
    expect(s.effectiveLayout().walls?.LEFT?.split?.lowerOptionId).toBe("id-STAINLESS_304_BRUSHED");
    expect(s.effectiveLayout().lighting?.temperature).toBe("COOL");
    // The fixtures keep following Montra's recommendation (the mirror appears at its spot).
    expect(s.layoutPlaced).toBe(false);
    expect(s.effectiveLayout().mirror).not.toBeNull();
    expect(s.edited).toBe(true);

    s.undo();
    expect(JSON.stringify([store.getState().selections, store.getState().layout])).toBe(before);
    expect(store.getState().past).toHaveLength(0);
    store.getState().redo();
    expect(store.getState().selections.w).toEqual(["id-LAMINATE_WHITE_GLOSS"]);
  });

  it("re-applying the same theme adds no history entry", () => {
    applyThemeResult(resolveTheme(themeById("modernWhite")!, ctx()));
    expect(applyThemeResult(resolveTheme(themeById("modernWhite")!, ctx()))).toBe(false);
    expect(store.getState().past).toHaveLength(1);
  });

  it("a later theme replaces the earlier one's per-wall treatments", () => {
    applyThemeResult(resolveTheme(themeById("modernWhite")!, ctx()));
    applyThemeResult(resolveTheme(themeById("economy")!, ctx()));
    expect(store.getState().effectiveLayout().walls).toBeUndefined();
    expect(store.getState().past).toHaveLength(2);
  });

  it("keeps the customer's own fixture placement when they placed things", () => {
    store.getState().setLayout({ skirtingMm: 150 });
    applyThemeResult(resolveTheme(themeById("hotel")!, ctx()));
    expect(store.getState().layoutPlaced).toBe(true);
    expect(store.getState().effectiveLayout().skirtingMm).toBe(150);
    expect(store.getState().past).toHaveLength(2);
  });

  it("«فاجئني» with a seed applies the same cabin every time", () => {
    applyThemeResult(resolveSurprise(7, ctx()));
    const a = JSON.stringify([store.getState().selections, store.getState().layout]);
    store.getState().undo();
    applyThemeResult(resolveSurprise(7, ctx()));
    expect(JSON.stringify([store.getState().selections, store.getState().layout])).toBe(a);
  });
});

describe("applying compliance fixes", () => {
  const input = (accessible: boolean) => {
    const s = store.getState();
    const ctxL = s.layoutContext();
    return {
      elevatorType: s.elevatorType,
      dimensions: s.dimensions,
      doors: s.doors,
      cop: s.cop,
      layout: s.effectiveLayout(),
      ratedLoadKg: s.ratedLoadKg,
      accessible,
      hasHandrail: ctxL.hasHandrail,
      hasMirror: ctxL.hasMirror,
      limits: s.limits(),
      handrailOptionId: "id-ROUND_STAINLESS",
      mirrorOptionId: "id-HALF_BACK_WALL",
    };
  };

  it("applies every fix as one undo step and the checks pass afterwards", () => {
    store.setState({ dimensions: { widthMm: 1000, depthMm: 1300, heightMm: 2300 }, doors: [{ id: "front", wall: "FRONT", widthMm: 700, offsetMm: 100, heightMm: 2100 }] });
    store.getState().reseatCop();
    const fix = fixCompliance(input(true));
    expect(applyComplianceFix(fix)).toBe(true);
    const s = store.getState();
    expect(s.past).toHaveLength(1);
    expect(s.selections.h).toEqual(["id-ROUND_STAINLESS"]);
    expect(s.selections.m).toEqual(["id-HALF_BACK_WALL"]);
    expect(s.dimensions).toMatchObject({ widthMm: 1100, depthMm: 1400 });
    expect(s.doors[0].widthMm).toBe(800);
    const failing = checkCompliance(input(true)).filter((c) => c.status === "fail");
    expect(failing).toEqual([]);

    s.undo();
    expect(store.getState().dimensions).toMatchObject({ widthMm: 1000, depthMm: 1300 });
    expect(store.getState().doors[0].widthMm).toBe(700);
    expect(store.getState().selections.h ?? []).toEqual([]);
  });

  it("does nothing (and records nothing) when everything already complies", () => {
    const first = fixCompliance(input(true));
    applyComplianceFix(first);
    const again = fixCompliance(input(true));
    expect(applyComplianceFix(again)).toBe(false);
    expect(store.getState().past).toHaveLength(1);
  });
});

describe("transactions and duplicate", () => {
  it("an empty transaction is a no-op that keeps redo", () => {
    store.getState().setDimensions({ widthMm: 1200 });
    store.getState().undo();
    expect(store.getState().future).toHaveLength(1);
    expect(applyDesignTransaction({})).toBe(false);
    expect(store.getState().future).toHaveLength(1);
  });

  it("Ctrl+D turns the design into an unsaved copy without an undo step", () => {
    store.setState({ designName: "Lobby", savedDesignId: "abc", savedHash: "h" });
    expect(duplicateDesign("copy")).toBe("Lobby (copy)");
    const s = store.getState();
    expect(s.savedDesignId).toBeNull();
    expect(s.savedHash).toBeNull();
    expect(s.past).toHaveLength(0);
  });
});
