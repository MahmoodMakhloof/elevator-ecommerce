import { describe, expect, it } from "vitest";
import { categoriesOf, colorFamily, familiesOf, filterOptions } from "./material-filter";
import type { CabinOption } from "./types";

const opt = (id: string, name: string, nameAr: string, specs: Record<string, unknown>): CabinOption => ({
  id,
  groupId: "g",
  code: id.toUpperCase(),
  name,
  nameAr,
  sortOrder: 0,
  specs,
});

const OPTIONS = [
  opt("carrara", "Carrara marble", "رخام كرارة", { colorHex: "#eeede9", category: "STONE", tags: ["veined", "light"] }),
  opt("galaxy", "Black Galaxy granite", "أسود جلاكسي", { colorHex: "#121212", category: "STONE", tags: ["speckled", "dark"] }),
  opt("walnut", "Walnut veneer", "قشرة جوز", { colorHex: "#6e4a32", category: "WOOD", tags: ["warm"] }),
  opt("gold", "Gold hairline", "ستانلس ذهبي", { colorHex: "#d4af37", category: "METAL" }),
  opt("steel", "Hairline steel", "ستانلس", { colorHex: "#c9ced3", category: "METAL" }),
  opt("crema", "Crema Marfil", "كريم مارفيل", { colorHex: "#e9dcc3", category: "STONE" }),
];

describe("colorFamily", () => {
  it("sorts representative finishes into the families people browse by", () => {
    expect(colorFamily("#f3f3f1")).toBe("WHITE");
    expect(colorFamily("#121212")).toBe("BLACK");
    expect(colorFamily("#c9ced3")).toBe("GREY");
    expect(colorFamily("#d4af37")).toBe("GOLD");
    expect(colorFamily("#6e4a32")).toBe("BROWN");
    expect(colorFamily("#e9dcc3")).toBe("CREAM");
    expect(colorFamily("#cdb893")).toBe("BEIGE");
    expect(colorFamily("not-a-colour")).toBe("GREY");
  });
});

describe("filterOptions", () => {
  it("filters by category and colour family", () => {
    expect(filterOptions(OPTIONS, { category: "METAL" }).map((o) => o.id)).toEqual(["gold", "steel"]);
    expect(filterOptions(OPTIONS, { family: "BLACK" }).map((o) => o.id)).toEqual(["galaxy"]);
  });

  it("searches English, Arabic (ignoring letter-form differences) and tags", () => {
    expect(filterOptions(OPTIONS, { query: "walnut" }).map((o) => o.id)).toEqual(["walnut"]);
    expect(filterOptions(OPTIONS, { query: "كرارة" }).map((o) => o.id)).toEqual(["carrara"]);
    expect(filterOptions(OPTIONS, { query: "كراره" }).map((o) => o.id)).toEqual(["carrara"]);
    expect(filterOptions(OPTIONS, { query: "اسود" }).map((o) => o.id)).toEqual(["galaxy"]);
    expect(filterOptions(OPTIONS, { query: "speckled" }).map((o) => o.id)).toEqual(["galaxy"]);
    expect(filterOptions(OPTIONS, { query: "hairline gold" }).map((o) => o.id)).toEqual(["gold"]);
  });

  it("limits to favourites", () => {
    expect(filterOptions(OPTIONS, { favoritesOnly: true, favorites: new Set(["steel"]) }).map((o) => o.id)).toEqual(["steel"]);
    expect(filterOptions(OPTIONS, { favoritesOnly: true }).length).toBe(0);
  });

  it("lists only the categories and families present", () => {
    expect(categoriesOf(OPTIONS)).toEqual(["STONE", "WOOD", "METAL"]);
    expect(familiesOf(OPTIONS)).toContain("GOLD");
    expect(familiesOf(OPTIONS)).not.toContain("COOL");
  });
});
