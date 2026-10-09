import { describe, expect, it } from "vitest";
import { heroBannerCopy, pickHeroBanner, type HeroBanner } from "./hero-banner";

const banner = (over: Partial<HeroBanner> = {}): HeroBanner => ({
  id: "b1",
  title: "Supply, install, maintain",
  titleAr: "توريد ، تركيب ، صيانة",
  description: "",
  descriptionAr: "مونترا | كل احتياجات المصاعد.\nمنصة لتوريد قطع الغيار.",
  eyebrow: "",
  eyebrowAr: "مصاعد مونترا تعني الثقة",
  image: "https://api.montralift.com/uploads/x.png",
  link: null,
  isActive: true,
  order: 0,
  ...over,
});

describe("pickHeroBanner", () => {
  it("returns null when the API gave nothing", () => {
    expect(pickHeroBanner([])).toBeNull();
    expect(pickHeroBanner({ data: [] })).toBeNull();
    expect(pickHeroBanner(undefined)).toBeNull();
    expect(pickHeroBanner("garbage")).toBeNull();
  });

  it("accepts both the bare-array and the { data } response shapes", () => {
    expect(pickHeroBanner([banner()])?.id).toBe("b1");
    expect(pickHeroBanner({ data: [banner()] })?.id).toBe("b1");
  });

  it("takes the first active banner by order and ignores inactive ones", () => {
    const list = [
      banner({ id: "off", isActive: false, order: 0 }),
      banner({ id: "second", order: 5 }),
      banner({ id: "first", order: 1 }),
    ];
    expect(pickHeroBanner(list)?.id).toBe("first");
  });

  it("keeps only internal paths or https links", () => {
    expect(pickHeroBanner([banner({ link: "/services/installation" })])?.link).toBe("/services/installation");
    expect(pickHeroBanner([banner({ link: "https://montralift.com/studio" })])?.link).toBe("https://montralift.com/studio");
    expect(pickHeroBanner([banner({ link: "javascript:alert(1)" })])?.link).toBeNull();
    expect(pickHeroBanner([banner({ link: "http://example.com" })])?.link).toBeNull();
    expect(pickHeroBanner([banner({ link: "  " })])?.link).toBeNull();
  });

  it("skips a banner that has no title in either language", () => {
    expect(pickHeroBanner([banner({ title: "", titleAr: "  " })])).toBeNull();
  });
});

describe("heroBannerCopy", () => {
  it("prefers the Arabic field in Arabic and falls back to the other language", () => {
    const b = banner();
    expect(heroBannerCopy(b, "ar")).toEqual({
      eyebrow: "مصاعد مونترا تعني الثقة",
      title: "توريد ، تركيب ، صيانة",
      description: "مونترا | كل احتياجات المصاعد.\nمنصة لتوريد قطع الغيار.",
    });
    // English fields are empty here, so English readers still get the Arabic copy
    // rather than a blank hero.
    expect(heroBannerCopy(b, "en")).toEqual({
      eyebrow: "مصاعد مونترا تعني الثقة",
      title: "Supply, install, maintain",
      description: "مونترا | كل احتياجات المصاعد.\nمنصة لتوريد قطع الغيار.",
    });
  });

  it("returns undefined for fields empty in both languages", () => {
    const copy = heroBannerCopy(banner({ eyebrow: "", eyebrowAr: null, description: null, descriptionAr: "" }), "ar");
    expect(copy.eyebrow).toBeUndefined();
    expect(copy.description).toBeUndefined();
  });
});
