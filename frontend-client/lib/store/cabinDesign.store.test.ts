import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { CabinQuote } from "@/lib/cabin/types";
const quoteCabin = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiClient: { quoteCabin: (...args: unknown[]) => quoteCabin(...args) },
}));
const { useCabinDesignStore: store } = await import("./cabinDesign.store");
const quote = {
  total: 25000,
  currency: "EGP",
  lines: [],
} as unknown as CabinQuote;
beforeEach(() => {
  vi.useFakeTimers();
  store.getState().reset();
  quoteCabin.mockReset();
  store.setState({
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
});
