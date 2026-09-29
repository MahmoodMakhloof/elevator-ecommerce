import { describe, expect, it } from "vitest";
import {
  doorRange,
  DOOR_GAP_MM,
  findDoorSlot,
  fitDoors,
  freeSpans,
  COP_CORNER_MM,
  COP_WIDTH_MM,
  copFitsOn,
  defaultCopPlacement,
  fitCop,
  cabinCarriesDoorLeaves,
  type DoorPlacement,
} from "./geometry";

const cabin = { widthMm: 1400, depthMm: 1100, heightMm: 2300 };
const door = (id: string, offsetMm: number, widthMm = 600, wall: DoorPlacement["wall"] = "FRONT"): DoorPlacement => ({
  id,
  wall,
  offsetMm,
  widthMm,
});

describe("door placement", () => {
  it("leaves a gap between neighbouring doors but not at the corners", () => {
    expect(freeSpans("FRONT", [door("a", 400)], cabin)).toEqual([
      [0, 400 - DOOR_GAP_MM],
      [1000 + DOOR_GAP_MM, 1400],
    ]);
  });

  it("centres a new door on the requested spot when it fits", () => {
    expect(findDoorSlot("BACK", 700, 900, [], cabin)).toEqual({ offsetMm: 250, widthMm: 900 });
  });

  it("slides a new door clear of an existing one instead of overlapping it", () => {
    const slot = findDoorSlot("FRONT", 700, 400, [door("a", 0, 700)], cabin)!;
    expect(slot.offsetMm).toBeGreaterThanOrEqual(700 + DOOR_GAP_MM);
  });

  it("shrinks a door to the widest free span, and refuses a full wall", () => {
    expect(findDoorSlot("FRONT", 700, 900, [door("a", 0, 700)], cabin)).toEqual({ offsetMm: 800, widthMm: 600 });
    expect(findDoorSlot("FRONT", 700, 900, [door("a", 0, 1100)], cabin)).toBeNull();
  });

  it("limits a door's travel to the span between its neighbours", () => {
    const doors = [door("a", 0, 400), door("b", 700, 300)];
    expect(doorRange(doors[1], doors, cabin)).toEqual([400 + DOOR_GAP_MM, 1400]);
  });

  it("re-seats doors without overlap when the cabin shrinks", () => {
    const fitted = fitDoors([door("a", 100, 600), door("b", 800, 600)], { ...cabin, widthMm: 1000 });
    const [a, b] = fitted;
    expect(a.offsetMm + a.widthMm + DOOR_GAP_MM).toBeLessThanOrEqual(b.offsetMm);
    expect(b.offsetMm + b.widthMm).toBeLessThanOrEqual(1000);
    expect(fitted.map((d) => d.id)).toEqual(["a", "b"]);
  });
});

describe("control panel placement", () => {
  it("goes beside the door, on the side with more room", () => {
    expect(defaultCopPlacement([door("a", 100, 800)], cabin)).toEqual({
      wall: "FRONT",
      offsetMm: 100 + 800 + DOOR_GAP_MM,
    });
    expect(defaultCopPlacement([door("a", 500, 800)], cabin)).toEqual({
      wall: "FRONT",
      offsetMm: 500 - DOOR_GAP_MM - COP_WIDTH_MM,
    });
  });

  it("moves to the side wall, in the corner by the door, when the door wall has no room", () => {
    const cop = defaultCopPlacement([door("a", 250, 900)], cabin)!;
    expect(cop).toEqual({ wall: "RIGHT", offsetMm: cabin.depthMm - COP_WIDTH_MM - COP_CORNER_MM });
    expect(copFitsOn("FRONT", [door("a", 250, 900)], cabin)).toBe(false);
  });

  it("slides clear of a door that is moved onto it", () => {
    const cop = fitCop({ wall: "LEFT", offsetMm: 400 }, [door("a", 500, 400, "LEFT")], cabin)!;
    expect(cop.wall).toBe("LEFT");
    const clear = cop.offsetMm + COP_WIDTH_MM <= 500 - DOOR_GAP_MM || cop.offsetMm >= 900 + DOOR_GAP_MM;
    expect(clear).toBe(true);
  });

  it("returns to the door when its own wall fills up", () => {
    const doors = [door("a", 100, 800), door("b", 0, 1100, "LEFT")];
    expect(fitCop({ wall: "LEFT", offsetMm: 400 }, doors, cabin)).toEqual(defaultCopPlacement(doors, cabin));
  });

  it("has no spot without a door", () => {
    expect(fitCop(null, [], cabin)).toBeNull();
  });
});

describe("cabinCarriesDoorLeaves", () => {
  it("only a HOME car carries its own door leaves; the rest get landing doors", () => {
    expect(cabinCarriesDoorLeaves("HOME")).toBe(true);
    for (const t of ["PASSENGER", "BED", "FREIGHT"] as const) expect(cabinCarriesDoorLeaves(t)).toBe(false);
  });

  it("an unknown type reads as PASSENGER (no leaves)", () => {
    expect(cabinCarriesDoorLeaves(undefined)).toBe(false);
    expect(cabinCarriesDoorLeaves(null)).toBe(false);
  });
});
