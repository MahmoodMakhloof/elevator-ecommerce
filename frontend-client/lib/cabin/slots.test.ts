import { describe, expect, it } from "vitest";
import { groupForSlot, pickBySlot, unslottedGroups } from "./slots";
import type { CabinCatalog } from "./types";

function catalog(): CabinCatalog {
  return {
    groups: [
      {
        id: "g-wall",
        code: "WALL_MATERIAL",
        name: "Wall material",
        pricingBasis: "PER_SQM_WALL",
        selectionMode: "SINGLE",
        isRequired: true,
        sortOrder: 0,
        options: [
          { id: "o-wall-1", groupId: "g-wall", code: "WOOD", name: "Wood", sortOrder: 0 },
        ],
      },
      {
        // Unknown code, but explicitly claims the FLOOR slot.
        id: "g-custom-floor",
        code: "SOMETHING_ELSE",
        name: "Custom floor",
        pricingBasis: "PER_SQM_FLOOR",
        selectionMode: "SINGLE",
        isRequired: true,
        sortOrder: 1,
        renderSlot: "FLOOR",
        options: [
          { id: "o-floor-1", groupId: "g-custom-floor", code: "STONE", name: "Stone", sortOrder: 0 },
        ],
      },
      {
        id: "g-misc",
        code: "SOME_ACCESSORY",
        name: "Misc accessory",
        pricingBasis: "FLAT",
        selectionMode: "MULTI",
        isRequired: false,
        sortOrder: 2,
        options: [],
      },
    ],
  };
}

describe("groupForSlot / pickBySlot", () => {
  it("finds a group by renderSlot even when its code is unknown", () => {
    const cat = catalog();
    const group = groupForSlot(cat, "FLOOR");
    expect(group?.id).toBe("g-custom-floor");

    const picked = pickBySlot(cat, { "g-custom-floor": ["o-floor-1"] }, "FLOOR");
    expect(picked?.id).toBe("o-floor-1");
  });

  it("falls back to the legacy code when there is no renderSlot", () => {
    const cat = catalog();
    const group = groupForSlot(cat, "WALL");
    expect(group?.id).toBe("g-wall");

    const picked = pickBySlot(cat, { "g-wall": ["o-wall-1"] }, "WALL");
    expect(picked?.id).toBe("o-wall-1");
  });

  it("returns undefined when neither a slot nor the legacy code matches", () => {
    const cat = catalog();
    expect(groupForSlot(cat, "MIRROR")).toBeUndefined();
  });

  it("handles a null catalog", () => {
    expect(groupForSlot(null, "WALL")).toBeUndefined();
    expect(pickBySlot(null, {}, "WALL")).toBeUndefined();
  });
});

describe("unslottedGroups", () => {
  it("excludes groups claimed by a slot (either explicitly or via legacy code)", () => {
    const cat = catalog();
    const groups = unslottedGroups(cat);
    expect(groups.map((g) => g.id)).toEqual(["g-misc"]);
  });

  it("returns an empty array for a null catalog", () => {
    expect(unslottedGroups(null)).toEqual([]);
  });
});
