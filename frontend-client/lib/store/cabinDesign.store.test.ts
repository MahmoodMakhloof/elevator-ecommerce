import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { CabinQuote } from "@/lib/cabin/types";
const quoteCabin = vi.fn();
const getElevatorTypes = vi.fn();
const getCabinCatalog = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    quoteCabin: (...args: unknown[]) => quoteCabin(...args),
    getElevatorTypes: (...args: unknown[]) => getElevatorTypes(...args),
    getCabinCatalog: (...args: unknown[]) => getCabinCatalog(...args),
  },
}));
const {
  useCabinDesignStore: store,
  FALLBACK_PROFILE,
  FALLBACK_PROFILES,
  DIMENSION_LIMITS,
  QUOTE_THROTTLED,
  QUOTE_FAILED,
  QUOTE_TIMEOUT_MS,
} = await import("./cabinDesign.store");
const useCabinDesignStore = store;
const quote = {
  total: 25000,
  currency: "EGP",
  lines: [],
} as unknown as CabinQuote;
beforeEach(() => {
  vi.useFakeTimers();
  store.getState().reset();
  quoteCabin.mockReset();
  getElevatorTypes.mockReset();
  store.setState({
    profiles: null,
    catalog: { groups: [] },
    doors: [
      {
        id: "front",
        wall: "FRONT",
        widthMm: 900,
        offsetMm: 200,
        heightMm: 2200,
      },
    ],
    dimensions: { widthMm: 1400, depthMm: 1100, heightMm: 2300 },
  });
});
afterEach(() => {
  store.getState().reset();
  vi.useRealTimers();
});
describe("cabin design integrity", () => {
  it("invalidates the visible quote immediately after an edit", () => {
    store.setState({ quote });
    store.getState().setDimensions({ widthMm: 1200 });
    expect(store.getState().quote).toBeNull();
    expect(store.getState().quoteLoading).toBe(true);
  });
  it("ignores an old response during the new-edit debounce window", async () => {
    let resolve!: (value: CabinQuote) => void;
    quoteCabin.mockReturnValue(
      new Promise<CabinQuote>((r) => {
        resolve = r;
      }),
    );
    const request = store.getState().refreshQuote();
    store.getState().setDimensions({ widthMm: 1250 });
    resolve(quote);
    await request;
    expect(store.getState().quote).toBeNull();
  });
  it("does not restore an in-flight quote after reset", async () => {
    let resolve!: (value: CabinQuote) => void;
    quoteCabin.mockReturnValue(
      new Promise<CabinQuote>((r) => {
        resolve = r;
      }),
    );
    const request = store.getState().refreshQuote();
    store.getState().reset();
    resolve(quote);
    await request;
    expect(store.getState().quote).toBeNull();
  });
  it("fits door width, height and position when the cabin shrinks", () => {
    store.getState().setDimensions({ widthMm: 800, heightMm: 2000 });
    expect(store.getState().doors[0]).toMatchObject({
      widthMm: 800,
      heightMm: 2000,
      offsetMm: 0,
    });
  });
  it("requires a loaded catalog before quoting", () => {
    store.setState({ catalog: null });
    expect(store.getState().validate().ok).toBe(false);
  });
  it("reprices and validates door edits", async () => {
    quoteCabin.mockResolvedValue(quote);
    store.setState({ quote });
    store.getState().setDoorWidth("front", 800);
    expect(store.getState().quote).toBeNull();
    await vi.advanceTimersByTimeAsync(600);
    expect(quoteCabin).toHaveBeenCalledOnce();
  });
  it("a 429 shows the throttled sentinel (never the raw text) and retries on its own", async () => {
    quoteCabin.mockRejectedValueOnce({
      response: { status: 429, data: { message: "ThrottlerException: Too Many Requests" }, headers: {} },
    });
    quoteCabin.mockResolvedValueOnce(quote);
    await store.getState().refreshQuote();
    expect(store.getState().quoteError).toBe(QUOTE_THROTTLED);
    expect(store.getState().quoteLoading).toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(quoteCabin).toHaveBeenCalledTimes(2);
    expect(store.getState().quote).toEqual(quote);
    expect(store.getState().quoteError).toBeNull();
  });
});
describe("price that never comes back", () => {
  it("stops «Pricing…» after QUOTE_TIMEOUT_MS, aborts the request and says so; Retry asks again", async () => {
    let signal: AbortSignal | undefined;
    quoteCabin.mockImplementationOnce((_design: unknown, opts?: { signal?: AbortSignal }) => {
      signal = opts?.signal;
      return new Promise(() => {});
    });
    const request = store.getState().refreshQuote();
    expect(store.getState().quoteLoading).toBe(true);
    await vi.advanceTimersByTimeAsync(QUOTE_TIMEOUT_MS);
    await request;
    expect(store.getState().quoteLoading).toBe(false);
    expect(store.getState().quoteError).toBe(QUOTE_FAILED);
    expect(signal?.aborted).toBe(true);

    quoteCabin.mockResolvedValueOnce(quote);
    await store.getState().refreshQuote();
    expect(store.getState().quote).toEqual(quote);
    expect(store.getState().quoteError).toBeNull();
  });
  it("no response or a 5xx is QUOTE_FAILED; a 422 keeps the server's words", async () => {
    quoteCabin.mockRejectedValueOnce({ code: "ERR_NETWORK", message: "Network Error" });
    await store.getState().refreshQuote();
    expect(store.getState().quoteError).toBe(QUOTE_FAILED);
    quoteCabin.mockRejectedValueOnce({ response: { status: 502, data: "Bad Gateway", headers: {} } });
    await store.getState().refreshQuote();
    expect(store.getState().quoteError).toBe(QUOTE_FAILED);
    quoteCabin.mockRejectedValueOnce({ response: { status: 422, data: { message: "No factory builds glass walls this tall" }, headers: {} } });
    await store.getState().refreshQuote();
    expect(store.getState().quoteError).toBe("No factory builds glass walls this tall");
    expect(store.getState().quoteLoading).toBe(false);
  });
  it("a quick answer leaves no watchdog behind", async () => {
    quoteCabin.mockResolvedValueOnce(quote);
    await store.getState().refreshQuote();
    await vi.advanceTimersByTimeAsync(QUOTE_TIMEOUT_MS * 2);
    expect(store.getState().quote).toEqual(quote);
    expect(store.getState().quoteError).toBeNull();
  });
});
describe("door editing", () => {
  it("never lets a new door overlap an existing one", () => {
    // Two passenger doors (700 mm minimum each) need more than a 1400 mm wall.
    store.getState().setDimensions({ widthMm: 2000 });
    store.getState().setDoorWidth("front", 700);
    store.getState().moveDoor("front", 0);
    expect(store.getState().addDoorAt("FRONT", 250)).toBe(true);
    const [first, second] = store.getState().doors;
    const [left, right] = [first, second].sort((a, b) => a.offsetMm - b.offsetMm);
    expect(left.offsetMm + left.widthMm).toBeLessThan(right.offsetMm);
  });
  it("adds a door to another wall and selects it", () => {
    expect(store.getState().addDoor("LEFT")).toBe(true);
    const added = store.getState().doors.at(-1)!;
    expect(added.wall).toBe("LEFT");
    expect(store.getState().selectedDoorId).toBe(added.id);
  });
  it("refuses a door on a wall with no room left", () => {
    store.getState().setDoorWidth("front", 1400);
    expect(store.getState().addDoor("FRONT")).toBe(false);
    expect(store.getState().doors).toHaveLength(1);
  });
  it("moves a door to another wall", () => {
    expect(store.getState().setDoorWall("front", "BACK")).toBe(true);
    expect(store.getState().doors[0]).toMatchObject({ wall: "BACK", offsetMm: 250 });
  });
  it("keeps a dragged door out of its neighbour", () => {
    store.getState().setDimensions({ widthMm: 2000 });
    store.getState().setDoorWidth("front", 700);
    store.getState().moveDoor("front", 0);
    expect(store.getState().addDoorAt("FRONT", 1000, 400)).toBe(true);
    store.getState().moveDoor("front", 5000);
    const [front, other] = store.getState().doors;
    expect(front.offsetMm + front.widthMm).toBeLessThanOrEqual(other.offsetMm);
  });
});

describe("elevator types", () => {
  it("setElevatorType clamps size, trims doors, and replaces disallowed openings", () => {
    const s = useCabinDesignStore.getState();
    s.loadDesign({
      elevatorType: "FREIGHT",
      widthMm: 3000,
      depthMm: 5000,
      heightMm: 3000,
      doorPlacements: [
        { wall: "FRONT", offsetMm: 100, widthMm: 2500, opening: "VERTICAL_BIPARTING" },
        { wall: "BACK", offsetMm: 100, widthMm: 2500, opening: "VERTICAL_BIPARTING" },
      ],
      optionIds: [],
    });
    useCabinDesignStore.getState().setElevatorType("HOME");
    const st = useCabinDesignStore.getState();
    expect(st.elevatorType).toBe("HOME");
    expect(st.dimensions.widthMm).toBeLessThanOrEqual(1400);
    expect(st.doors.length).toBeGreaterThan(0);
    expect(
      st.doors.every(
        (d) => d.widthMm <= 900 && (d.opening === "SWING" || d.opening === "SIDE_2"),
      ),
    ).toBe(true);
    expect(st.doors.every((d) => d.heightMm! <= st.dimensions.heightMm - 100)).toBe(true);
  });

  it("setElevatorType trims doors to the new type's maximum and keeps at least one", () => {
    store.setState({
      dimensions: { widthMm: 2500, depthMm: 3000, heightMm: 2300 },
      doors: [
        { id: "a", wall: "FRONT", offsetMm: 0, widthMm: 800, heightMm: 2100 },
        { id: "b", wall: "BACK", offsetMm: 0, widthMm: 800, heightMm: 2100 },
        { id: "c", wall: "LEFT", offsetMm: 0, widthMm: 800, heightMm: 2100 },
        { id: "d", wall: "RIGHT", offsetMm: 0, widthMm: 800, heightMm: 2100 },
      ],
    });
    store.getState().setElevatorType("BED");
    const st = store.getState();
    expect(st.doors.length).toBeLessThanOrEqual(2);
    expect(st.doors.length).toBeGreaterThanOrEqual(1);
    expect(st.doors.every((d) => d.widthMm >= 900)).toBe(true);
    expect(st.cop).not.toBeNull();
  });

  it("setElevatorType keeps an automatic load automatic, and a chosen load becomes the type default", () => {
    store.getState().setElevatorType("BED");
    expect(store.getState().ratedLoadKg).toBeNull();
    store.getState().setRatedLoad(1600);
    store.getState().setElevatorType("FREIGHT");
    expect(store.getState().ratedLoadKg).toBe(2000);
  });

  it("uses the fallback profiles until the API answers", () => {
    expect(FALLBACK_PROFILES.map((p) => p.code)).toEqual(["PASSENGER", "BED", "FREIGHT", "HOME"]);
    expect(FALLBACK_PROFILE.code).toBe("PASSENGER");
    expect(DIMENSION_LIMITS.maxWidthMm).toBe(FALLBACK_PROFILE.limits.maxWidthMm);
    store.getState().setElevatorType("HOME");
    expect(store.getState().profile().code).toBe("HOME");
    expect(store.getState().limits().maxWidthMm).toBe(1400);
  });

  it("loadProfiles re-clamps the design to the loaded profile without a history entry", async () => {
    const tight = {
      ...FALLBACK_PROFILE,
      limits: { ...FALLBACK_PROFILE.limits, maxWidthMm: 1200, maxDoors: 1 },
    };
    getElevatorTypes.mockResolvedValue([tight, ...FALLBACK_PROFILES.slice(1)]);
    store.getState().addDoor("BACK");
    store.setState({ past: [], future: [] });
    await store.getState().loadProfiles();
    const st = store.getState();
    expect(st.profiles).not.toBeNull();
    expect(st.dimensions.widthMm).toBe(1200);
    expect(st.doors).toHaveLength(1);
    expect(st.canUndo()).toBe(false);
  });

  it("keeps the fallback profiles when the API fails", async () => {
    getElevatorTypes.mockRejectedValue(new Error("down"));
    await store.getState().loadProfiles();
    expect(store.getState().profiles).toBeNull();
    expect(store.getState().profile().code).toBe("PASSENGER");
  });

  it("refuses a door beyond the type's maximum", () => {
    store.getState().setElevatorType("BED");
    expect(store.getState().doors).toHaveLength(1);
    expect(store.getState().addDoor("BACK")).toBe(true);
    expect(store.getState().addDoor("LEFT")).toBe(false);
    expect(store.getState().doors).toHaveLength(2);
  });

  it("gives a new door the type's default opening, width and height", () => {
    store.getState().addDoor("BACK");
    const added = store.getState().doors.at(-1)!;
    expect(added).toMatchObject({ opening: "CENTER", widthMm: 800, heightMm: 2100 });
  });

  it("removeDoor never removes the last door, and records no history for it", () => {
    store.setState({ past: [] });
    expect(store.getState().removeDoor("front")).toBe(false);
    expect(store.getState().doors).toHaveLength(1);
    expect(store.getState().past).toHaveLength(0);
    store.getState().addDoor("BACK");
    const back = store.getState().doors.at(-1)!.id;
    expect(store.getState().removeDoor(back)).toBe(true);
    expect(store.getState().doors.map((d) => d.id)).toEqual(["front"]);
  });

  it("a new door opens like the existing doors when they all agree", () => {
    store.getState().setAllDoorOpenings("SIDE_2");
    store.getState().addDoor("BACK");
    expect(store.getState().doors.map((d) => d.opening)).toEqual(["SIDE_2", "SIDE_2"]);
  });

  it("setDimensions keeps every door at least 100 mm under the ceiling", () => {
    store.getState().setDoorHeight("front", 2700);
    store.getState().setDimensions({ heightMm: 2150 });
    expect(store.getState().doors[0].heightMm).toBe(2050);
  });

  it("setDoorHeight clamps to the profile and the cabin height", () => {
    store.getState().setDoorHeight("front", 5000);
    expect(store.getState().doors[0].heightMm).toBe(2200);
    store.getState().setDoorHeight("front", 100);
    expect(store.getState().doors[0].heightMm).toBe(2000);
  });

  it("setDoorOpening ignores an opening the type does not allow", () => {
    store.getState().setDoorOpening("front", "SIDE_2");
    expect(store.getState().doors[0].opening).toBe("SIDE_2");
    store.getState().setDoorOpening("front", "SWING");
    expect(store.getState().doors[0].opening).toBe("SIDE_2");
  });

  it("setAllDoorOpenings changes every door as one undo step", () => {
    store.getState().addDoor("BACK");
    expect(store.getState().doors).toHaveLength(2);
    store.setState({ past: [], future: [] });
    store.getState().setAllDoorOpenings("SIDE_2");
    expect(store.getState().doors.map((d) => d.opening)).toEqual(["SIDE_2", "SIDE_2"]);
    expect(store.getState().past).toHaveLength(1);
    store.getState().undo();
    expect(store.getState().doors.map((d) => d.opening)).not.toContain("SIDE_2");
    expect(store.getState().canUndo()).toBe(false);
  });

  it("setAllDoorOpenings ignores an opening the type does not allow, without a history entry", () => {
    store.setState({ past: [] });
    store.getState().setAllDoorOpenings("SWING");
    expect(store.getState().doors[0].opening).not.toBe("SWING");
    expect(store.getState().past).toHaveLength(0);
  });

  it("applySizePreset sets the size and load", () => {
    const preset = FALLBACK_PROFILE.sizePresets[1];
    store.getState().applySizePreset(preset);
    expect(store.getState().dimensions).toEqual({
      widthMm: preset.widthMm,
      depthMm: preset.depthMm,
      heightMm: preset.heightMm,
    });
    expect(store.getState().ratedLoadKg).toBe(preset.ratedLoadKg);
  });

  it("applyModel with finishesOnly changes only the finishes", () => {
    store.setState({
      catalog: {
        groups: [
          {
            id: "g1", code: "WALL", name: "Wall", pricingBasis: "FLAT", selectionMode: "SINGLE",
            isRequired: true, sortOrder: 0,
            options: [{ id: "o1", groupId: "g1", code: "O1", name: "O1", sortOrder: 0 }],
          },
        ],
      },
    });
    const before = store.getState();
    const model = {
      id: "m1", code: "M1", name: "M1", widthMm: 2000, depthMm: 2400, heightMm: 2300,
      defaultDoorPlacements: [{ wall: "FRONT" as const, offsetMm: 0, widthMm: 1200 }],
      modelOptions: [{ optionId: "o1" }], elevatorType: "BED" as const, ratedLoadKg: 1600,
    };
    store.getState().applyModel(model, { finishesOnly: true });
    let st = store.getState();
    expect(st.selections).toEqual({ g1: ["o1"] });
    expect(st.modelId).toBe("m1");
    expect(st.elevatorType).toBe("PASSENGER");
    expect(st.dimensions).toEqual(before.dimensions);
    expect(st.doors).toEqual(before.doors);

    store.getState().applyModel(model);
    st = store.getState();
    expect(st.elevatorType).toBe("BED");
    expect(st.ratedLoadKg).toBe(1600);
    expect(st.dimensions.depthMm).toBe(2400);
    expect(st.doors[0]).toMatchObject({ opening: "SIDE_2", heightMm: 2100, widthMm: 1200 });
  });
});

describe("applyModel required groups", () => {
  const group = (id: string, isRequired: boolean, optionIds: string[]) => ({
    id, code: id.toUpperCase(), name: id, pricingBasis: "FLAT", selectionMode: "SINGLE",
    isRequired, sortOrder: 0,
    options: optionIds.map((o, i) => ({ id: o, groupId: id, code: o, name: o, sortOrder: i })),
  });
  const model = {
    id: "m2", code: "M2", name: "M2", widthMm: 1400, depthMm: 1400, heightMm: 2300,
    defaultDoorPlacements: [{ wall: "FRONT" as const, offsetMm: 0, widthMm: 900 }],
    // Covers the wall only; says nothing about the floor or the lighting.
    modelOptions: [{ optionId: "wall-gold" }],
    elevatorType: "PASSENGER" as const, ratedLoadKg: 630,
  };

  beforeEach(() => {
    store.setState({
      catalog: {
        groups: [
          group("wall", true, ["wall-steel", "wall-gold"]),
          group("floor", true, ["floor-marble", "floor-granite"]),
          group("light", false, ["light-led"]),
        ],
      } as never,
      selections: { floor: ["floor-granite"], light: ["light-led"] },
    });
  });

  it("fills required groups the model does not cover with their defaults; model picks win", () => {
    store.getState().applyModel(model);
    expect(store.getState().selections).toEqual({ wall: ["wall-gold"], floor: ["floor-marble"] });
    expect(store.getState().validate().ok).toBe(true);
  });

  it("with finishesOnly keeps the customer's choices and fills only empty required groups", () => {
    store.setState({ selections: { light: ["light-led"] } });
    store.getState().applyModel(model, { finishesOnly: true });
    expect(store.getState().selections).toEqual({
      wall: ["wall-gold"],
      floor: ["floor-marble"],
      light: ["light-led"],
    });

    store.setState({ selections: { floor: ["floor-granite"] } });
    store.getState().applyModel(model, { finishesOnly: true });
    expect(store.getState().selections).toEqual({ wall: ["wall-gold"], floor: ["floor-granite"] });
  });
});

describe("history", () => {
  it("undo restores the previous type and size; redo reapplies", () => {
    const before = store.getState().dimensions;
    store.getState().setElevatorType("BED");
    const bed = store.getState().dimensions;
    expect(bed).not.toEqual(before);
    store.getState().undo();
    expect(store.getState().elevatorType).toBe("PASSENGER");
    expect(store.getState().dimensions).toEqual(before);
    expect(store.getState().canRedo()).toBe(true);
    store.getState().redo();
    expect(store.getState().elevatorType).toBe("BED");
    expect(store.getState().dimensions).toEqual(bed);
    expect(store.getState().canRedo()).toBe(false);
  });

  it("a drag makes one history entry", () => {
    store.getState().checkpoint();
    for (const x of [210, 220, 230, 240, 250]) store.getState().moveDoor("front", x);
    expect(store.getState().doors[0].offsetMm).toBe(250);
    store.getState().undo();
    expect(store.getState().doors[0].offsetMm).toBe(200);
    expect(store.getState().canUndo()).toBe(false);
  });

  it("checkpoint skips duplicates and keeps at most 50 entries", () => {
    store.getState().checkpoint();
    store.getState().checkpoint();
    expect(store.getState().past).toHaveLength(1);
    for (let i = 0; i < 60; i += 1) store.getState().setDimensions({ widthMm: 1000 + i * 10 });
    expect(store.getState().past).toHaveLength(50);
  });

  it("a new edit clears the redo stack", () => {
    store.getState().setDimensions({ widthMm: 1200 });
    store.getState().undo();
    expect(store.getState().canRedo()).toBe(true);
    store.getState().setDimensions({ widthMm: 1300 });
    expect(store.getState().canRedo()).toBe(false);
  });

  it("undo reprices the restored design", () => {
    store.getState().setDimensions({ widthMm: 1200 });
    store.setState({ quote });
    store.getState().undo();
    expect(store.getState().quote).toBeNull();
  });

  it("reset and loadDesign clear the history", () => {
    store.getState().setDimensions({ widthMm: 1200 });
    store.getState().loadDesign({
      widthMm: 1300, depthMm: 1400, heightMm: 2300,
      doorPlacements: [{ wall: "FRONT", offsetMm: 0, widthMm: 800 }], optionIds: [],
    });
    expect(store.getState().canUndo()).toBe(false);
    store.getState().setDimensions({ widthMm: 1200 });
    store.getState().reset();
    expect(store.getState().canUndo()).toBe(false);
  });

  it("history is not persisted", () => {
    const partialize = store.persist.getOptions().partialize!;
    store.getState().setDimensions({ widthMm: 1200 });
    const saved = partialize(store.getState()) as Record<string, unknown>;
    expect(saved).not.toHaveProperty("past");
    expect(saved).not.toHaveProperty("future");
    expect(saved).toMatchObject({ elevatorType: "PASSENGER", ratedLoadKg: null, designName: "", savedDesignId: null });
  });
});

describe("persistence and payloads", () => {
  it("rehydrates a v1 persisted state as PASSENGER", () => {
    const migrate = store.persist.getOptions().migrate!;
    const v1 = {
      modelId: null,
      dimensions: { widthMm: 1400, depthMm: 1100, heightMm: 2300 },
      doors: [],
      selections: {},
      cop: null,
    };
    const migrated = migrate(v1, 1) as Record<string, unknown>;
    expect(migrated).toMatchObject({
      elevatorType: "PASSENGER",
      ratedLoadKg: null,
      designName: "",
      savedDesignId: null,
      dimensions: v1.dimensions,
    });
    expect(store.persist.getOptions().version).toBe(2);
  });

  it("merge brings a hostile stored blob back inside a known profile", () => {
    const { merge, migrate } = store.persist.getOptions();
    const blob = {
      modelId: null,
      elevatorType: "ESCALATOR",
      ratedLoadKg: 999999,
      dimensions: { widthMm: 4000, depthMm: 1400, heightMm: 2300 },
      doors: Array.from({ length: 8 }, (_, i) => ({
        id: `d${i}`,
        wall: (["FRONT", "BACK", "LEFT", "RIGHT"] as const)[i % 4],
        offsetMm: 100,
        widthMm: 800,
      })),
      selections: {},
      cop: null,
    };
    for (const persisted of [blob, migrate!(blob, 1)]) {
      const merged = merge!(persisted, store.getState()) as ReturnType<typeof store.getState>;
      expect(merged.elevatorType).toBe("PASSENGER");
      expect(merged.dimensions.widthMm).toBeLessThanOrEqual(2500);
      expect(merged.doors.length).toBeGreaterThan(0);
      expect(merged.doors.length).toBeLessThanOrEqual(4);
      const allowed = FALLBACK_PROFILES.find((p) => p.code === "PASSENGER")!.openings;
      for (const door of merged.doors) expect(allowed).toContain(door.opening);
    }
    const merged = merge!(blob, store.getState()) as ReturnType<typeof store.getState>;
    expect(merged.ratedLoadKg).toBe(10000);
    const noLoad = merge!({ ...blob, ratedLoadKg: "abc" }, store.getState()) as ReturnType<typeof store.getState>;
    expect(noLoad.ratedLoadKg).toBeNull();
    const tiny = merge!({ ...blob, ratedLoadKg: 3 }, store.getState()) as ReturnType<typeof store.getState>;
    expect(tiny.ratedLoadKg).toBe(50);
  });

  it("buildInput carries type, load, door opening and height", () => {
    store.getState().setElevatorType("BED");
    store.getState().setRatedLoad(1600);
    store.getState().setDesignName("Lobby");
    const input = store.getState().buildInput();
    expect(input.elevatorType).toBe("BED");
    expect(input.ratedLoadKg).toBe(1600);
    expect(input.doorPlacements[0]).toMatchObject({ opening: "SIDE_2", heightMm: 2100 });
    expect(input).not.toHaveProperty("name");
  });

  it("buildInput omits an automatic load", () => {
    expect(store.getState().buildInput()).not.toHaveProperty("ratedLoadKg");
    expect(store.getState().buildInput().elevatorType).toBe("PASSENGER");
  });

  it("loadDesign normalises an out-of-profile design and restores name and id", () => {
    store.getState().loadDesign({
      id: "d1", name: "Villa", elevatorType: "HOME", ratedLoadKg: 250,
      widthMm: 3000, depthMm: 3000, heightMm: 3000,
      doorPlacements: [
        { wall: "FRONT", offsetMm: 0, widthMm: 800, opening: "CENTER" },
        { wall: "BACK", offsetMm: 0, widthMm: 800 },
        { wall: "LEFT", offsetMm: 0, widthMm: 800 },
        { wall: "RIGHT", offsetMm: 0, widthMm: 800 },
      ],
      optionIds: [],
    });
    const st = store.getState();
    expect(st).toMatchObject({ designName: "Villa", savedDesignId: "d1", elevatorType: "HOME", ratedLoadKg: 250 });
    expect(st.dimensions).toEqual({ widthMm: 1400, depthMm: 1600, heightMm: 2400 });
    expect(st.doors).toHaveLength(3);
    expect(st.doors.every((d) => d.opening === "SWING" && d.heightMm! <= 2200)).toBe(true);
  });

  it("loadDesign before the catalog keeps its options until the catalog loads", async () => {
    store.setState({ catalog: null });
    store.getState().loadDesign({
      widthMm: 1100, depthMm: 1400, heightMm: 2300,
      doorPlacements: [{ wall: "FRONT", offsetMm: 150, widthMm: 800 }],
      optionIds: ["o2"],
    });
    getCabinCatalog.mockResolvedValue({
      groups: [
        {
          id: "g1", code: "WALL", name: "Wall", pricingBasis: "FLAT", selectionMode: "SINGLE",
          isRequired: true, sortOrder: 0,
          options: [
            { id: "o1", groupId: "g1", code: "O1", name: "O1", sortOrder: 0 },
            { id: "o2", groupId: "g1", code: "O2", name: "O2", sortOrder: 1 },
          ],
        },
      ],
    });
    await store.getState().loadCatalog();
    expect(store.getState().selections).toEqual({ g1: ["o2"] });
    expect(store.getState().canUndo()).toBe(false);
  });
});

describe("saved state (task 14)", () => {
  it("markSaved records the id and the hash", () => {
    store.getState().markSaved("d1", "h1");
    expect(store.getState()).toMatchObject({ savedDesignId: "d1", savedHash: "h1" });
  });

  it("a different saved id forgets the old hash; the same id keeps it", () => {
    store.getState().markSaved("d1", "h1");
    store.getState().setSavedDesignId("d1");
    expect(store.getState().savedHash).toBe("h1");
    store.getState().setSavedDesignId(null);
    expect(store.getState()).toMatchObject({ savedDesignId: null, savedHash: null });
  });

  it("reset, startFromScratch and loadDesign clear the saved hash", () => {
    store.getState().markSaved("d1", "h1");
    store.getState().reset();
    expect(store.getState().savedHash).toBeNull();

    store.getState().markSaved("d1", "h1");
    store.getState().startFromScratch();
    expect(store.getState()).toMatchObject({ savedDesignId: null, savedHash: null });

    store.getState().markSaved("d1", "h1");
    store.getState().loadDesign({
      id: "d2", widthMm: 1100, depthMm: 1400, heightMm: 2300, doorPlacements: [], optionIds: [],
    });
    expect(store.getState()).toMatchObject({ savedDesignId: "d2", savedHash: null });
  });

  it("persists the saved hash with the design, so a reload still reads as saved", () => {
    store.getState().markSaved("d1", "h1");
    const persisted = store.persist.getOptions().partialize!(store.getState()) as Record<string, unknown>;
    expect(persisted).toMatchObject({ savedDesignId: "d1", savedHash: "h1" });
  });

  it("undo does not touch the saved hash", () => {
    store.getState().setDimensions({ widthMm: 1200 });
    store.getState().markSaved("d1", "h1");
    store.getState().undo();
    expect(store.getState().savedHash).toBe("h1");
  });
});

describe("design epoch and edited flag (task 14 fix)", () => {
  it("reset, startFromScratch and loadDesign each bump the epoch; edits and undo do not", () => {
    const e0 = store.getState().designEpoch;
    store.getState().reset();
    expect(store.getState().designEpoch).toBe(e0 + 1);
    store.getState().startFromScratch();
    expect(store.getState().designEpoch).toBe(e0 + 2);
    store.getState().loadDesign({ widthMm: 1100, depthMm: 1400, heightMm: 2300, doorPlacements: [], optionIds: [] });
    expect(store.getState().designEpoch).toBe(e0 + 3);
    store.getState().setDimensions({ widthMm: 1200 });
    store.getState().undo();
    store.getState().markSaved("d1", "h");
    expect(store.getState().designEpoch).toBe(e0 + 3);
  });

  it("does not persist the epoch, but persists the edited flag", () => {
    const persisted = store.persist.getOptions().partialize!(store.getState()) as Record<string, unknown>;
    expect(persisted).not.toHaveProperty("designEpoch");
    expect(persisted).toHaveProperty("edited");
  });

  it("an undoable edit marks the design edited; replacing the design clears it", () => {
    store.getState().startFromScratch();
    expect(store.getState().edited).toBe(false);
    store.getState().setDimensions({ widthMm: 1200 });
    expect(store.getState().edited).toBe(true);
    store.getState().reset();
    expect(store.getState().edited).toBe(false);
  });
});

describe("fixtures layout", () => {
  const withMirror = () =>
    store.setState({
      catalog: {
        groups: [
          { id: "m", code: "MIRROR", name: "Mirror", renderSlot: "MIRROR", selectionMode: "SINGLE", isRequired: false, pricingBasis: "FLAT", sortOrder: 0, options: [{ id: "half", groupId: "m", code: "HALF", name: "Half", sortOrder: 0 }] },
          { id: "h", code: "HANDRAIL", name: "Handrail", renderSlot: "HANDRAIL", selectionMode: "SINGLE", isRequired: false, pricingBasis: "FLAT", sortOrder: 1, options: [{ id: "round", groupId: "h", code: "ROUND", name: "Round", sortOrder: 0 }] },
        ],
      } as never,
      selections: { m: ["half"], h: ["round"] },
    });

  it("follows Montra's recommendation until the customer places something", () => {
    withMirror();
    const s = store.getState();
    expect(s.layout).toBeNull();
    expect(s.effectiveLayout().handrail.walls).toEqual(["BACK"]);
    expect(s.effectiveLayout().mirror?.wall).toBe("BACK");
    expect(s.buildInput().layout).toBeNull();
  });

  it("stores a placement as one undo step and sends it with the design", () => {
    withMirror();
    store.getState().setLayout({ handrail: { walls: ["LEFT", "RIGHT"], heightMm: 950 } });
    expect(store.getState().layout?.handrail).toEqual({ walls: ["LEFT", "RIGHT"], heightMm: 950 });
    expect(store.getState().buildInput().layout?.handrail.walls).toEqual(["LEFT", "RIGHT"]);
    store.getState().undo();
    expect(store.getState().layout).toBeNull();
  });

  it("reports issues with fixes, and applying a fix clears them", () => {
    withMirror();
    store.getState().setLayout({ mirror: { wall: "FRONT", offsetMm: 0, widthMm: 900, bottomMm: 1000, heightMm: 900 } });
    const issue = store.getState().layoutIssues().find((i) => i.code === "MIRROR_OVER_DOOR");
    expect(issue?.fix).toBeTruthy();
    store.getState().setLayout(issue!.fix!);
    expect(store.getState().layoutIssues().filter((i) => i.level === "error")).toEqual([]);
  });

  it("places a mirror or handrail chosen after the layout was edited, and hides unchosen ones", () => {
    withMirror();
    store.setState({ selections: {} });
    store.getState().setLayout({ skirtingMm: 150 });
    expect(store.getState().effectiveLayout().mirror).toBeNull();
    expect(store.getState().effectiveLayout().handrail.walls).toEqual([]);
    store.setState({ selections: { m: ["half"], h: ["round"] } });
    expect(store.getState().effectiveLayout().mirror?.wall).toBe("BACK");
    expect(store.getState().effectiveLayout().handrail.walls).toEqual(["BACK"]);
    expect(store.getState().effectiveLayout().skirtingMm).toBe(150);
  });

  it("keeps a re-seated mirror inside the DTO bounds on a cramped wall", () => {
    withMirror();
    store.getState().setLayout({ skirtingMm: 150 });
    store.getState().setDimensions({ widthMm: 800, depthMm: 800, heightMm: 2000 });
    const mirror = store.getState().effectiveLayout().mirror;
    if (mirror) {
      expect(mirror.widthMm).toBeGreaterThanOrEqual(200);
      expect(mirror.heightMm).toBeGreaterThanOrEqual(200);
    }
  });

  it("goes back to the recommendation on a new lift type or resetLayout", () => {
    withMirror();
    store.getState().setLayout({ skirtingMm: 150 });
    store.getState().resetLayout();
    expect(store.getState().layout).toBeNull();
    // Sent as an explicit null so saving clears a previously saved placement.
    expect(store.getState().buildInput()).toHaveProperty("layout", null);
    store.getState().setLayout({ skirtingMm: 150 });
    store.getState().setElevatorType("BED");
    expect(store.getState().layout).toBeNull();
  });
});

describe("design control v1 actions", () => {
  const wallGroup = {
    id: "w", code: "WALL_MATERIAL", name: "Walls", renderSlot: "WALL", selectionMode: "SINGLE", isRequired: true, pricingBasis: "FLAT", sortOrder: 0,
    options: ["steel", "wood", "stone"].map((id, i) => ({ id, groupId: "w", code: id.toUpperCase(), name: id, sortOrder: i })),
  };
  const copGroup = {
    id: "c", code: "CONTROL_PANEL", name: "Panel", renderSlot: "COP", selectionMode: "SINGLE", isRequired: false, pricingBasis: "FLAT", sortOrder: 1,
    options: [{ id: "lcd", groupId: "c", code: "STAINLESS_LCD", name: "LCD", sortOrder: 0 }],
  };
  const mirrorGroup = {
    id: "m", code: "MIRROR", name: "Mirror", renderSlot: "MIRROR", selectionMode: "SINGLE", isRequired: false, pricingBasis: "FLAT", sortOrder: 2,
    options: [{ id: "half", groupId: "m", code: "HALF", name: "Half", sortOrder: 0 }],
  };
  beforeEach(() => {
    store.setState({
      catalog: { groups: [wallGroup, copGroup, mirrorGroup] } as never,
      selections: { w: ["steel"], m: ["half"] },
    });
  });
  const s = () => store.getState();

  it("sets one wall's finish as one undo step, and redo brings it back", () => {
    s().setWallFinish("BACK", "wood");
    expect(s().effectiveLayout().walls).toEqual({ BACK: { optionId: "wood", split: null, glass: false } });
    expect(s().buildInput().layout?.walls?.BACK?.optionId).toBe("wood");
    s().undo();
    expect(s().layout).toBeNull();
    s().redo();
    expect(s().layout?.walls?.BACK?.optionId).toBe("wood");
  });

  it("keeps the fixtures following the recommendation while only design choices are set", () => {
    s().setWallFinish("LEFT", "wood");
    expect(s().layoutPlaced).toBe(false);
    expect(s().effectiveLayout().mirror?.wall).toBe("BACK");
    // A door on the back wall: the mirror moves on its own, the wall finish stays.
    store.setState({
      doors: [...s().doors, { id: "back", wall: "BACK", widthMm: 900, offsetMm: 200, heightMm: 2200 }],
    });
    expect(s().effectiveLayout().mirror?.wall).not.toBe("BACK");
    expect(s().effectiveLayout().walls?.LEFT?.optionId).toBe("wood");
  });

  it("clearing the last design choice goes back to Montra's default layout", () => {
    s().setWallFinish("LEFT", "wood");
    s().setWallFinish("LEFT", null);
    expect(s().layout).toBeNull();
    expect(s().buildInput().layout).toBeNull();
  });

  it("splits a wall into two tones, clamped to the car, and removes the split", () => {
    s().setWallSplit("BACK", { heightMm: 5000, lowerOptionId: "stone" });
    expect(s().effectiveLayout().walls?.BACK?.split).toEqual({ heightMm: 2000, lowerOptionId: "stone" });
    s().setWallSplit("BACK", null);
    expect(s().layout).toBeNull();
  });

  it("makes a wall glass; a mirror on it is an error whose fix moves the mirror", () => {
    s().setWallGlass("BACK", true);
    expect(s().effectiveLayout().walls?.BACK?.glass).toBe(true);
    // The recommendation already avoids the glass wall.
    expect(s().effectiveLayout().mirror?.wall).not.toBe("BACK");
    // A mirror the customer placed there is flagged, and the fix moves it.
    s().setLayout({ mirror: { wall: "BACK", offsetMm: 200, widthMm: 600, bottomMm: 1000, heightMm: 900 } });
    const issue = s().layoutIssues().find((i) => i.code === "GLASS_WALL_MIRROR");
    expect(issue?.fix?.mirror).toBeTruthy();
    s().setLayout(issue!.fix!);
    expect(s().layoutIssues().filter((i) => i.level === "error")).toEqual([]);
    expect(s().effectiveLayout().walls?.BACK?.glass).toBe(true);
  });

  it("flags glass on a wall that gets a door; the fix turns the glass off", () => {
    s().setWallGlass("FRONT", true);
    const issue = s().layoutIssues().find((i) => i.code === "GLASS_WALL_DOOR");
    expect(issue).toBeTruthy();
    s().setLayout(issue!.fix!);
    expect(s().layout).toBeNull();
  });

  it("applies one wall's finish and split to every wall, but never its glass", () => {
    s().setWallFinish("LEFT", "wood");
    s().setWallSplit("LEFT", { heightMm: 1100, lowerOptionId: "stone" });
    s().setWallGlass("LEFT", true);
    const before = s().past.length;
    s().applyWallToAll("LEFT");
    expect(s().past.length).toBe(before + 1);
    const walls = s().effectiveLayout().walls!;
    for (const w of ["FRONT", "BACK", "RIGHT"] as const)
      expect(walls[w]).toEqual({ optionId: "wood", split: { heightMm: 1100, lowerOptionId: "stone" }, glass: false });
    expect(walls.LEFT?.glass).toBe(true);
  });

  it("sets the lighting mood from partial patches over the default", () => {
    s().setLighting({ temperature: "WARM" });
    expect(s().effectiveLayout().lighting).toEqual({ temperature: "WARM", brightness: 80, cove: false });
    s().setLighting({ brightness: 10, cove: true });
    expect(s().effectiveLayout().lighting).toEqual({ temperature: "WARM", brightness: 30, cove: true });
    s().undo();
    expect(s().effectiveLayout().lighting?.cove).toBe(false);
  });

  it("starts the panel details from the chosen panel and patches them", () => {
    store.setState({ selections: { w: ["steel"], c: ["lcd"] } });
    expect(s().copDetails()).toEqual({ buttons: "ROUND", display: "LCD", braille: false });
    s().setCopDetails({ buttons: "SQUARE", braille: true });
    expect(s().effectiveLayout().cop).toEqual({ buttons: "SQUARE", display: "LCD", braille: true });
  });

  it("sets and clears the door and skirting finishes", () => {
    s().setDoorFinish("wood");
    s().setSkirtingFinish("stone");
    expect(s().buildInput().layout).toMatchObject({ doorFinishOptionId: "wood", skirtingOptionId: "stone" });
    s().setDoorFinish(null);
    s().setSkirtingFinish(null);
    expect(s().layout).toBeNull();
  });

  it("flags a wall finish that is not in the catalog", () => {
    s().setWallFinish("BACK", "retired");
    expect(s().layoutIssues().map((i) => i.code)).toContain("WALL_FINISH_UNKNOWN");
  });

  it("resetLayout puts the fixtures back but keeps the design choices", () => {
    s().setWallFinish("BACK", "wood");
    s().setLayout({ skirtingMm: 150 });
    expect(s().layoutPlaced).toBe(true);
    s().resetLayout();
    expect(s().layoutPlaced).toBe(false);
    expect(s().effectiveLayout().skirtingMm).toBe(100);
    expect(s().effectiveLayout().walls?.BACK?.optionId).toBe("wood");
  });

  it("carries design choices over a lift-type change, and round-trips them through loadDesign", () => {
    s().setLighting({ temperature: "COOL" });
    s().setElevatorType("BED");
    expect(s().effectiveLayout().lighting?.temperature).toBe("COOL");
    const input = s().buildInput();
    s().reset();
    s().loadDesign({ ...input, layout: input.layout, optionIds: input.optionIds });
    expect(s().effectiveLayout().lighting?.temperature).toBe("COOL");
  });
});
