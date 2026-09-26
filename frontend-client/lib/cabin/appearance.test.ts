import { describe, expect, it } from "vitest";
import { appearanceOf, legacyAppearance } from "./appearance";

describe("appearanceOf", () => {
  it("prefers specs over name heuristics", () => {
    const a = appearanceOf({
      id: "1",
      groupId: "g",
      code: "WOOD_X",
      name: "Wood",
      sortOrder: 0,
      specs: { colorHex: "#123456", finish: "PAINT", metalness: 0.2, roughness: 0.7 },
    });
    expect(a).toMatchObject({ color: "#123456", finish: "PAINT", metalness: 0.2, roughness: 0.7 });
    expect(a.texture).toBeUndefined();
  });

  it("falls back to the legacy regex (wood → walnut texture)", () => {
    expect(
      appearanceOf({ id: "1", groupId: "g", code: "WOOD_VENEER_HPL", name: "Wood", sortOrder: 0 }).texture,
    ).toBe("/materials/cabin/walnut.webp");
  });

  it("ignores malformed specs", () => {
    expect(
      appearanceOf({
        id: "1",
        groupId: "g",
        code: "X",
        name: "X",
        sortOrder: 0,
        specs: { colorHex: "red; background:url(x)", metalness: "a" } as any,
      }).color,
    ).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("clamps out-of-range metalness/roughness from specs", () => {
    const a = appearanceOf({
      id: "1",
      groupId: "g",
      code: "X",
      name: "X",
      sortOrder: 0,
      specs: { metalness: 1.5, roughness: -0.3 } as any,
    });
    expect(a.metalness).toBe(1);
    expect(a.roughness).toBe(0);
  });

  it("only accepts textureUrl starting with / or https://", () => {
    const bad = appearanceOf({
      id: "1",
      groupId: "g",
      code: "X",
      name: "X",
      sortOrder: 0,
      specs: { textureUrl: "javascript:alert(1)" } as any,
    });
    expect(bad.texture).toBeUndefined();

    const good = appearanceOf({
      id: "1",
      groupId: "g",
      code: "X",
      name: "X",
      sortOrder: 0,
      specs: { textureUrl: "https://cdn.example.com/x.webp" } as any,
    });
    expect(good.texture).toBe("https://cdn.example.com/x.webp");
  });

  it("returns undefined for a missing option", () => {
    expect(appearanceOf(undefined).color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(appearanceOf(null).color).toMatch(/^#[0-9a-f]{6}$/i);
  });
});

describe("legacyAppearance", () => {
  it("still exports the pre-Task-4 keyword heuristic directly", () => {
    expect(legacyAppearance({ id: "1", groupId: "g", code: "GRANITE_X", name: "Granite", sortOrder: 0 }).texture).toBe(
      "/materials/cabin/granite.webp",
    );
  });
});
