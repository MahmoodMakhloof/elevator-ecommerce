import { describe, expect, it } from "vitest";
import { realSpecs } from "./specs";

describe("realSpecs", () => {
  it("drops the parser's name echo and duplicate brand, keeps a measurement the name states", () => {
    // Real shape of a production row (catalog-data/excel/montra-catalog.xlsx).
    const item = { name: "Guide Rail 16 mm Imported", nameAr: "دليل 16 مم مستورد", brand: "EGEC" };
    const specs = { mm: "16", brand: "EGEC", model: "Guide Rail 16 mm Imported" };
    expect(realSpecs(specs, item)).toEqual([{ key: "mm", label: "المقاس", value: "16 مم" }]);
  });

  it("drops the unitless `variant` artifact", () => {
    const item = { name: "Operating Panel CSBK 0100", nameAr: "بوتونيرة المتحدة CSBK 0100", brand: "X" };
    expect(realSpecs({ variant: "0100", model: item.name, brand: "X" }, item)).toEqual([]);
  });

  it("drops a measurement the name does not back with the same unit (kW parsed as kg)", () => {
    const item = { name: "Inverter 7.5 kW", nameAr: "انفرتر 7.5 كيلو وات- شنايدر - 220 فولت", brand: null };
    const rows = realSpecs({ kg: "7.5", volt: "220" }, item);
    expect(rows).toEqual([{ key: "volt", label: "الجهد", value: "220 فولت" }]);
  });

  it("does not match a number that is only part of a larger one", () => {
    const item = { name: "Rope", nameAr: "حبل 116 مم", brand: null };
    expect(realSpecs({ mm: "16" }, item)).toEqual([]);
  });

  it("keeps load in kg when the name says so", () => {
    const item = { name: "Sicor machine", nameAr: "ماكينة مصعد سيكور 9حصان 480 كجم سرعتان إيطالي", brand: null };
    expect(realSpecs({ kg: "480", hp: "9" }, item)).toEqual([
      { key: "kg", label: "الحمولة", value: "480 كجم" },
      { key: "hp", label: "القدرة", value: "9 حصان" },
    ]);
  });

  it("labels a kilogram figure as weight when the item is not a machine", () => {
    const item = { name: "Motor oil 4 kg", nameAr: "زيت موتور 4 كجم", brand: null };
    expect(realSpecs({ kg: "4" }, item)).toEqual([{ key: "kg", label: "الوزن", value: "4 كجم" }]);
  });

  it("labels known descriptive keys in Arabic and translates enum values", () => {
    const item = { name: "Mitsubishi Gearless Motor 2000kg", nameAr: "ماكينة", brand: "Mitsubishi" };
    const rows = realSpecs(
      { power: "15kW", origin: "JAPAN", machineType: "GEARLESS", speed: 2.5, features: ["LED", "", "Fire"] },
      item,
    );
    expect(rows).toEqual([
      { key: "power", label: "القدرة", value: "15kW" },
      { key: "origin", label: "بلد المنشأ", value: "اليابان" },
      { key: "machineType", label: "نوع الماكينة", value: "بدون جير (Gearless)" },
      { key: "speed", label: "السرعة", value: "2.5" },
      { key: "features", label: "المميزات", value: "LED، Fire" },
    ]);
  });

  it("shows unknown keys as typed and English labels for the en locale", () => {
    const item = { name: "Door", nameAr: "باب", brand: null };
    expect(realSpecs({ "عدد الضلف": "2", origin: "ITALY" }, item, "en")).toEqual([
      { key: "عدد الضلف", label: "عدد الضلف", value: "2" },
      { key: "origin", label: "Origin", value: "ITALY" },
    ]);
  });

  it("drops empty, null and object values and a model that restates the Arabic name", () => {
    const item = { name: "Door", nameAr: "باب أوتاك 80 سم", brand: null };
    expect(
      realSpecs({ a: "", b: null, c: { x: 1 }, d: [], model: "باب  أوتاك 80 سم", " ": "x" }, item),
    ).toEqual([]);
  });

  it("keeps a model code that differs from the name, and a brand when the item has none", () => {
    const item = { name: "Door 80", nameAr: "باب 80", brand: null };
    expect(realSpecs({ model: "OTD02", brand: "OTAK" }, item)).toEqual([
      { key: "model", label: "الموديل", value: "OTD02" },
      { key: "brand", label: "العلامة التجارية", value: "OTAK" },
    ]);
  });

  it("returns nothing for missing specs", () => {
    expect(realSpecs(undefined, { name: "x" })).toEqual([]);
    expect(realSpecs(null, { name: "x" })).toEqual([]);
  });
});
