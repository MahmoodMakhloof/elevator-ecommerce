import { describe, expect, it } from "vitest";
import { DOOR_FRAME_FINISH, finishGroupName, isDoorFinishGroup } from "./finish-labels";

const door = { code: "DOOR_STYLE", name: "Door style", nameAr: "نمط الباب" };

describe("isDoorFinishGroup", () => {
  it("prefers renderSlot and falls back to the legacy code", () => {
    expect(isDoorFinishGroup({ code: "DOOR_STYLE" })).toBe(true);
    expect(isDoorFinishGroup({ code: "X", renderSlot: "DOOR" })).toBe(true);
    expect(isDoorFinishGroup({ code: "DOOR_STYLE", renderSlot: "WALL" })).toBe(false);
    expect(isDoorFinishGroup({ code: "WALL_MATERIAL" })).toBe(false);
  });
});

describe("finishGroupName", () => {
  it("names the door group the door frame finish on non-HOME cars", () => {
    for (const t of ["PASSENGER", "BED", "FREIGHT", undefined] as const) {
      expect(finishGroupName(t, door, "en")).toBe(DOOR_FRAME_FINISH.en);
      expect(finishGroupName(t, door, "ar")).toBe("تشطيب حلق الباب");
    }
  });

  it("keeps the catalog name on a HOME car and for every other group", () => {
    expect(finishGroupName("HOME", door, "en")).toBe("Door style");
    expect(finishGroupName("HOME", door, "ar")).toBe("نمط الباب");
    expect(finishGroupName("PASSENGER", { code: "WALL_MATERIAL", name: "Walls", nameAr: null }, "ar")).toBe("Walls");
  });
});
