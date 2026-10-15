import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Shared-link previews (task 15): a shared design is shown in the studio's
 * store, but the visitor's own design must survive in localStorage — through
 * the preview, a reload mid-preview, and leaving the page.
 *
 * Runs against a real (in-memory) localStorage so the persist middleware's
 * actual writes are checked, not just `partialize`.
 */
const memory = new Map<string, string>();
const fakeStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: () => null,
  length: 0,
};
vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", fakeStorage);

const quoteCabin = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    quoteCabin: (...args: unknown[]) => quoteCabin(...args),
    getElevatorTypes: vi.fn(),
    getCabinCatalog: vi.fn(),
  },
}));

const { useCabinDesignStore: store } = await import("./cabinDesign.store");

const KEY = "cabin-design-storage";
const CATALOG = {
  groups: [
    { id: "g-wall", code: "WALL", isRequired: true, options: [{ id: "o-steel" }, { id: "o-gold" }] },
  ],
} as never;

/** The design the visitor had before opening a link. */
function ownDesign() {
  store.setState({
    catalog: CATALOG,
    elevatorType: "PASSENGER",
    designName: "My villa lift",
    savedDesignId: "mine-1",
    savedHash: "hash-mine",
    edited: true,
    dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
    doors: [{ id: "d1", wall: "FRONT", widthMm: 800, offsetMm: 150, heightMm: 2100, opening: "CENTER" }],
    selections: { "g-wall": ["o-steel"] },
  });
}

const SHARED = {
  name: "Hospital block B",
  elevatorType: "BED" as const,
  ratedLoadKg: 1600,
  widthMm: 1400,
  depthMm: 2400,
  heightMm: 2300,
  doorPlacements: [{ wall: "FRONT" as const, widthMm: 1100, offsetMm: 150, heightMm: 2100, opening: "SIDE_2" as const }],
  copPlacement: null,
  modelId: null,
  optionIds: ["o-gold"],
};

function stored() {
  const raw = memory.get(KEY);
  return raw ? (JSON.parse(raw).state as Record<string, unknown>) : null;
}

beforeEach(() => {
  vi.useFakeTimers();
  memory.clear();
  quoteCabin.mockReset();
  store.getState().endSharedPreview();
  store.getState().reset();
  ownDesign();
});

afterEach(() => {
  store.getState().endSharedPreview();
  vi.useRealTimers();
});

describe("shared-link preview", () => {
  it("shows the shared design while localStorage keeps the visitor's own", () => {
    expect(stored()).toMatchObject({ designName: "My villa lift", savedDesignId: "mine-1" });

    store.getState().beginSharedPreview(SHARED);

    const s = store.getState();
    expect(s.sharedPreview).toBe(true);
    expect(s.elevatorType).toBe("BED");
    expect(s.designName).toBe("Hospital block B");
    expect(s.savedDesignId).toBeNull();
    expect(s.selections).toEqual({ "g-wall": ["o-gold"] });

    // Every write during the preview is the visitor's design, untouched.
    expect(stored()).toMatchObject({
      designName: "My villa lift",
      savedDesignId: "mine-1",
      savedHash: "hash-mine",
      elevatorType: "PASSENGER",
      dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
      selections: { "g-wall": ["o-steel"] },
    });
    expect(store.persist.getOptions().partialize!(s)).toMatchObject({ designName: "My villa lift" });
  });

  it("survives a reload mid-preview: rehydrating reads the visitor's design", async () => {
    store.getState().beginSharedPreview(SHARED);
    // Something in the preview changes state and triggers another write.
    store.setState({ selectedDoorId: null });

    // A hard refresh: fresh module state, same localStorage.
    vi.resetModules();
    const fresh = (await import("./cabinDesign.store")).useCabinDesignStore;
    await fresh.persist.rehydrate();
    const s = fresh.getState();
    expect(s.sharedPreview).toBe(false);
    expect(s.designName).toBe("My villa lift");
    expect(s.savedDesignId).toBe("mine-1");
    expect(s.elevatorType).toBe("PASSENGER");
  });

  it("puts the visitor's design back on leaving", () => {
    store.getState().beginSharedPreview(SHARED);
    store.getState().endSharedPreview();

    const s = store.getState();
    expect(s.sharedPreview).toBe(false);
    expect(s.designName).toBe("My villa lift");
    expect(s.savedDesignId).toBe("mine-1");
    expect(s.savedHash).toBe("hash-mine");
    expect(s.elevatorType).toBe("PASSENGER");
    expect(s.selections).toEqual({ "g-wall": ["o-steel"] });
    expect(stored()).toMatchObject({ designName: "My villa lift", savedDesignId: "mine-1" });
  });

  it("a second link mid-preview keeps the visitor's design as the stash", () => {
    store.getState().beginSharedPreview(SHARED);
    store.getState().beginSharedPreview({ ...SHARED, name: "Another", elevatorType: "FREIGHT" as never, widthMm: 1500, depthMm: 2700 });
    expect(store.getState().designName).toBe("Another");
    store.getState().endSharedPreview();
    expect(store.getState().designName).toBe("My villa lift");
  });

  it("never asks for a price while previewing", () => {
    store.getState().beginSharedPreview(SHARED);
    vi.advanceTimersByTime(5000);
    store.getState().scheduleQuote();
    vi.advanceTimersByTime(5000);
    expect(quoteCabin).not.toHaveBeenCalled();
    expect(store.getState().quote).toBeNull();
    expect(store.getState().quoteLoading).toBe(false);
  });

  it("opening a copy makes the shared design the visitor's unsaved working design", () => {
    quoteCabin.mockResolvedValue({ total: 1, currency: "EGP", lines: [] });
    store.getState().beginSharedPreview(SHARED);
    store.getState().adoptSharedPreview("Hospital block B (copy)");

    const s = store.getState();
    expect(s.sharedPreview).toBe(false);
    expect(s.designName).toBe("Hospital block B (copy)");
    expect(s.savedDesignId).toBeNull();
    expect(s.savedHash).toBeNull();
    expect(s.edited).toBe(true);
    expect(s.elevatorType).toBe("BED");
    // Now it persists, and leaving the page afterwards does not restore anything.
    expect(stored()).toMatchObject({ designName: "Hospital block B (copy)", savedDesignId: null, elevatorType: "BED" });
    store.getState().endSharedPreview();
    expect(store.getState().designName).toBe("Hospital block B (copy)");
    // And it is priced again.
    vi.advanceTimersByTime(1000);
    expect(quoteCabin).toHaveBeenCalled();
  });

  it("never writes the design key during a preview, and leaving picks up another tab's newer save", () => {
    store.getState().beginSharedPreview(SHARED);
    // Another tab saves its own, newer design while this tab previews.
    const otherTab = JSON.stringify({
      state: { ...stored(), designName: "Saved in tab 2", savedDesignId: "mine-2", savedHash: "hash-2" },
      version: 2,
    });
    memory.set(KEY, otherTab);

    // Changes during the preview must not touch storage at all.
    store.setState({ selectedDoorId: null });
    store.getState().setDesignName("renamed in preview");
    vi.advanceTimersByTime(2000);
    expect(memory.get(KEY)).toBe(otherTab);

    store.getState().endSharedPreview();
    const s = store.getState();
    expect(s.sharedPreview).toBe(false);
    expect(s.designName).toBe("Saved in tab 2");
    expect(s.savedDesignId).toBe("mine-2");
    expect(stored()).toMatchObject({ designName: "Saved in tab 2", savedDesignId: "mine-2" });
  });

  it("falls back to the stash when storage is empty on leaving", () => {
    store.getState().beginSharedPreview(SHARED);
    memory.clear();
    store.getState().endSharedPreview();
    expect(store.getState().designName).toBe("My villa lift");
    expect(stored()).toMatchObject({ designName: "My villa lift", savedDesignId: "mine-1" });
  });

  it("outside a preview, end and adopt do nothing", () => {
    store.getState().endSharedPreview();
    store.getState().adoptSharedPreview("x");
    expect(store.getState().designName).toBe("My villa lift");
    expect(store.getState().savedDesignId).toBe("mine-1");
  });

  it("shows a shared design's wall finishes and lighting, and puts the visitor's own back after", () => {
    store.getState().setWallFinish("BACK", "o-gold");
    const layout = {
      handrail: { walls: [], heightMm: 900 },
      mirror: null,
      featurePanel: null,
      skirtingMm: 100,
      walls: { LEFT: { optionId: "o-steel", split: { heightMm: 1100, lowerOptionId: "o-gold" }, glass: false } },
      lighting: { temperature: "COOL" as const, brightness: 60, cove: true },
    };
    store.getState().beginSharedPreview({ ...SHARED, layout });
    const shown = store.getState().effectiveLayout();
    expect(shown.walls).toEqual(layout.walls);
    expect(shown.lighting).toEqual(layout.lighting);
    expect(stored()?.layout).toMatchObject({ walls: { BACK: { optionId: "o-gold" } } });

    store.getState().endSharedPreview();
    const own = store.getState().effectiveLayout();
    expect(own.walls).toEqual({ BACK: { optionId: "o-gold", split: null, glass: false } });
    expect(own.lighting).toBeUndefined();
    expect(store.getState().layoutPlaced).toBe(false);
  });
});

