import { describe, expect, it } from "vitest";
import { buildHomeStats, showcaseProjects, topBrands } from "./home-data";

describe("buildHomeStats", () => {
  it("omits failed numbers instead of showing zero", () => {
    const s = buildHomeStats({ itemsTotal: undefined, categories: [], brands: [] });
    expect(s.products).toBeUndefined();
    expect(s.categories).toBeUndefined();
    expect(s.brands).toBeUndefined();
    expect(s.governorates).toBe(27);
  });

  it("keeps real counts", () => {
    const s = buildHomeStats({ itemsTotal: 1195, categories: [{}, {}], brands: [{}, {}, {}] });
    expect(s).toEqual({ products: 1195, categories: 2, brands: 3, governorates: 27 });
  });

  it("ignores a non-numeric total", () => {
    expect(buildHomeStats({ itemsTotal: "many", categories: [], brands: [] }).products).toBeUndefined();
  });
});

describe("topBrands", () => {
  it("keeps brands without logos, sorts by product count, drops empty ones", () => {
    const b = (name: string, productCount: number, logo?: string | null) => ({
      id: name,
      name,
      slug: name,
      productCount,
      logo,
    });
    const out = topBrands([b("a", 5), b("b", 0), b("c", 50, "/l.png"), b("d", 20, null)] as never, 2);
    expect(out.map((x) => x.name)).toEqual(["c", "d"]);
  });
});

describe("showcaseProjects", () => {
  const p = (id: string, images: string[]) => ({
    id,
    title: id,
    titleAr: null,
    governorate: "Cairo",
    buildingType: "x",
    floors: 5,
    elevatorsCount: 1,
    description: "",
    images,
    completedAt: null,
  });

  it("needs three projects with a cover", () => {
    expect(showcaseProjects([p("1", ["a"]), p("2", ["b"]), p("3", [])])).toEqual([]);
  });

  it("returns up to max projects that have a cover", () => {
    const list = [p("1", ["a"]), p("2", ["b"]), p("3", ["c"]), p("4", []), p("5", ["e"])];
    expect(showcaseProjects(list, 3, 3).map((x) => x.id)).toEqual(["1", "2", "3"]);
  });
});
