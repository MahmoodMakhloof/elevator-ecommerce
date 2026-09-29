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
        specs: { colorHex: "red; background:url(x)", metalness: "a" },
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
      specs: { metalness: 1.5, roughness: -0.3 },
    });
    expect(a.metalness).toBe(1);
    expect(a.roughness).toBe(0);
  });

  const textureCase = (textureUrl: string) =>
    appearanceOf({
      id: "1",
      groupId: "g",
      code: "X",
      name: "X",
      sortOrder: 0,
      specs: { textureUrl },
    }).texture;

  it("rejects protocol-relative and non-http(s) textureUrl values", () => {
    expect(textureCase("//evil.com/x")).toBeUndefined();
    expect(textureCase("/\\evil.com/x")).toBeUndefined();
    expect(textureCase("javascript:alert(1)")).toBeUndefined();
    expect(textureCase("data:image/png;base64,xx")).toBeUndefined();
    expect(textureCase("http://x")).toBeUndefined();
  });

  it("accepts a same-origin path or an https:// textureUrl", () => {
    expect(textureCase("/materials/cabin/steel.webp")).toBe("/materials/cabin/steel.webp");
    expect(textureCase("https://cdn.example/x.webp")).toBe("https://cdn.example/x.webp");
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

describe("appearanceOf — generated materials", () => {
  const opt = (specs: Record<string, unknown>) => ({ id: "1", groupId: "g", code: "X", name: "X", sortOrder: 0, specs });

  it("uses a valid procedural spec and defaults its tile to the family's real scale", () => {
    const a = appearanceOf(opt({ colorHex: "#eeeeee", category: "STONE", procedural: { family: "MARBLE", seed: 3 } }));
    expect(a.procedural?.family).toBe("MARBLE");
    expect(a.procedural?.seed).toBe(3);
    expect(a.tileMm).toBe(1200);
    expect(a.category).toBe("STONE");
    expect(a.texture).toBeUndefined();
  });

  it("lets an uploaded photo win over the generated material", () => {
    const a = appearanceOf(opt({ textureUrl: "/uploads/x.webp", procedural: { family: "WOOD" }, tileMm: 900 }));
    expect(a.texture).toBe("/uploads/x.webp");
    expect(a.procedural).toBeUndefined();
    expect(a.tileMm).toBe(900);
  });

  it("drops a malformed procedural spec, category, pattern and clamps the tile", () => {
    const a = appearanceOf(
      opt({ colorHex: "#111111", procedural: { family: "PLUTONIUM" }, category: "LAVA", ceilingPattern: { id: "NOPE" }, tileMm: 1e9 }),
    );
    expect(a.procedural).toBeUndefined();
    expect(a.category).toBeUndefined();
    expect(a.ceilingPattern).toBeUndefined();
    expect(a.tileMm).toBe(6000);
  });

  it("reads a ceiling pattern, backlit unless told otherwise", () => {
    expect(appearanceOf(opt({ ceilingPattern: { id: "STAR_8" } })).ceilingPattern).toEqual({ id: "STAR_8", lit: true });
    expect(appearanceOf(opt({ ceilingPattern: { id: "DOTS", lit: false } })).ceilingPattern).toEqual({ id: "DOTS", lit: false });
  });

  it("keeps only string tags", () => {
    expect(appearanceOf(opt({ colorHex: "#222222", tags: ["warm", 3, "veined"] })).tags).toEqual(["warm", "veined"]);
  });
});
