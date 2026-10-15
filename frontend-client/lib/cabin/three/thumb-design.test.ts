import { describe, expect, it } from "vitest";
import type { CabinCatalog, CabinModel } from "@/lib/cabin/types";
import { selectionsForModel, thumbDesign, thumbKey } from "./thumb-design";

const catalog = {
  groups: [
    { id: "WALL", code: "WALL_MATERIAL", name: "Walls", isRequired: true, options: [{ id: "STEEL", code: "STEEL" }, { id: "OAK", code: "OAK" }] },
    { id: "FLOOR", code: "FLOOR_MARBLE", name: "Floor", isRequired: true, options: [{ id: "MARBLE", code: "MARBLE" }] },
    { id: "MIRROR", code: "MIRROR", name: "Mirror", renderSlot: "MIRROR", isRequired: false, options: [{ id: "M1", code: "M1" }] },
  ],
} as unknown as CabinCatalog;

const model = {
  id: "ref",
  code: "REF",
  name: "Ref",
  widthMm: 1100,
  depthMm: 1400,
  heightMm: 2300,
  elevatorType: "PASSENGER",
  defaultDoorPlacements: [{ wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 2100, opening: "CENTER" }],
  modelOptions: [{ optionId: "OAK" }, { optionId: "M1" }, { optionId: "UNKNOWN" }],
} as unknown as CabinModel;

describe("reference thumbnails", () => {
  it("sort a model's options into groups and fill required ones", () => {
    expect(selectionsForModel(model, catalog)).toEqual({ WALL: ["OAK"], MIRROR: ["M1"], FLOOR: ["MARBLE"] });
  });

  it("build the design the studio would (doors, recommended mirror)", () => {
    const design = thumbDesign(model, catalog);
    expect(design.dimensions).toEqual({ widthMm: 1100, depthMm: 1400, heightMm: 2300 });
    expect(design.doors).toHaveLength(1);
    expect(design.doors[0].id).toBe("ref-door-0");
    expect(design.layout.mirror).not.toBeNull();
  });

  it("key on everything that shows, and only that", () => {
    const key = thumbKey(thumbDesign(model, catalog), catalog);
    expect(thumbKey(thumbDesign({ ...model, name: "Renamed" }, catalog), catalog)).toBe(key);
    expect(thumbKey(thumbDesign({ ...model, widthMm: 1200 }, catalog), catalog)).not.toBe(key);
    const restyled = {
      groups: catalog.groups.map((g) =>
        g.id === "WALL" ? { ...g, options: g.options.map((o) => (o.id === "OAK" ? { ...o, specs: { colorHex: "#222222" } } : o)) } : g,
      ),
    } as CabinCatalog;
    expect(thumbKey(thumbDesign(model, restyled), restyled)).not.toBe(key);
    expect(key).toMatch(/^v1-[0-9a-z]+$/);
  });
});
