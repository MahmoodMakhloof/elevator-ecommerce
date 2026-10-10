import { describe, expect, it } from "vitest";
import { productDescription, productTitle } from "./product-meta";

const machine = {
  name: "Montanari 10 HP two-speed",
  nameAr: "ماكينة مونتناري 10 حصان سرعتين",
  brand: "Montanari",
  category: { name: "Machines", nameAr: "الماكينات والجر" },
  finalPrice: 0,
  stockAvailability: { isAvailable: true, totalStock: 3 },
};

describe("productTitle", () => {
  it("answers the price question with the real price when priced", () => {
    expect(productTitle({ ...machine, finalPrice: 48500 })).toBe(
      "ماكينة مونتناري 10 حصان سرعتين — السعر 48,500 ج.م | مونترا",
    );
  });

  it("never invents a price for an unpriced item", () => {
    const t = productTitle(machine);
    expect(t).toBe("ماكينة مونتناري 10 حصان سرعتين — السعر والمواصفات | مونترا");
    expect(t).not.toMatch(/\d+,\d+|ج\.م/);
  });

  it("drops the brand suffix before truncating the product name", () => {
    const long = { ...machine, nameAr: "كارت تحكم حسين مجموعة الدوبلكس 8 وقفة إنفرتر" };
    const t = productTitle(long);
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t).toContain("كارت تحكم حسين مجموعة الدوبلكس 8 وقفة إنفرتر");
    expect(t).not.toContain("| مونترا");
  });

  it("keeps every title within 60 characters", () => {
    const huge = { ...machine, nameAr: "باب ".repeat(30).trim() };
    expect(productTitle(huge).length).toBeLessThanOrEqual(60);
  });

  it("falls back to the English name", () => {
    expect(productTitle({ ...machine, nameAr: null })).toContain("Montanari 10 HP two-speed");
  });
});

describe("productDescription", () => {
  it("is unique per product and states price and stock only when true", () => {
    const priced = productDescription({ ...machine, finalPrice: 48500 });
    expect(priced).toContain("سعر ماكينة مونتناري 10 حصان سرعتين في مصر 48,500 ج.م — متوفر.");

    const outOfStock = productDescription({
      ...machine,
      finalPrice: 48500,
      stockAvailability: { isAvailable: false, totalStock: 0 },
    });
    expect(outOfStock).not.toContain("متوفر");

    const unpriced = productDescription(machine);
    expect(unpriced).toContain("اطلب عرض سعر");
    expect(unpriced).not.toMatch(/ج\.م/);
  });

  it("includes the category, never the brand field, and never claims cash on delivery", () => {
    // The brand field holds sourcing-store names (e.g. "El Gamal Elevator
    // Supplies"), so it must never reach a search snippet.
    const d = productDescription({ ...machine, brand: "El Gamal Elevator Supplies" });
    expect(d).toContain("من قسم الماكينات والجر");
    expect(d).not.toContain("El Gamal");
    expect(d).not.toContain("ماركة");
    expect(d).not.toContain("عند الاستلام");
  });

  it("leads a written description with the live price and stock", () => {
    const seoDescription = "انفرتر ياباني بديل مناسب لانفرتر ماكينة الاسانسير المعطل، مع مراجعة تيار الموتور قبل الطلب.";
    const priced = productDescription({ ...machine, finalPrice: 48500, seoDescription });
    expect(priced).toMatch(/^السعر [\d,]+ ج\.م — متوفر\. انفرتر/);
    expect(priced.length).toBeLessThanOrEqual(156);

    const outOfStock = productDescription({
      ...machine,
      finalPrice: 48500,
      seoDescription,
      stockAvailability: { isAvailable: false, totalStock: 0 },
    });
    expect(outOfStock).toMatch(/^السعر [\d,]+ ج\.م\. انفرتر/);

    const unpriced = productDescription({ ...machine, seoDescription, finalPrice: 0 });
    expect(unpriced).toBe(seoDescription);
  });

  it("stays within the search snippet length", () => {
    const d = productDescription({ ...machine, nameAr: "كونتاكتور ".repeat(20) });
    expect(d.length).toBeLessThanOrEqual(156);
  });
});
