import { describe, expect, it } from "vitest";
import {
  doorRange,
  DOOR_GAP_MM,
  findDoorSlot,
  fitDoors,
  freeSpans,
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
