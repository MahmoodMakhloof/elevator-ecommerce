import { describe, expect, it } from "vitest";
import { thisYear } from "./this-year";

describe("thisYear", () => {
  it("moves a passed year in a title to this one", () => {
    expect(thisYear("أسعار ماكينات مصاعد مونتناري 2026 — كل القدرات | مونترا", 2027)).toBe("أسعار ماكينات مصاعد مونتناري 2027 — كل القدرات | مونترا");
    expect(thisYear("تكلفة تركيب اسانسير 2027: جدول الأسعار", 2029)).toBe("تكلفة تركيب اسانسير 2029: جدول الأسعار");
  });

  it("leaves this year, a year to come, a product's year and other numbers", () => {
    for (const s of ["أسعار 2026", "معرض 2028", "أسعار كارت حسين — شاشة 2024 ودوبلكس", "كود 120265", "حمولة 2000 كجم", "EN 81-20:2020"]) expect(thisYear(s, 2026)).toBe(s);
    expect(thisYear("أسعار كارت حسين 2026 — شاشة 2024 ودوبلكس", 2027)).toBe("أسعار كارت حسين 2027 — شاشة 2024 ودوبلكس");
  });
});
