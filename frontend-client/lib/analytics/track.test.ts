import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/types";
import { toGaItem } from "./track";

const item = (over: Partial<Item> = {}) =>
  ({
    id: "i1",
    name: "Door Motor",
    nameAr: "موتور باب",
    category: { id: "c1", name: "Doors", nameAr: "أبواب" },
    brand: "Fermator",
    finalPrice: 0,
    ...over,
  }) as Item;

describe("toGaItem", () => {
  it("reports the Arabic names shoppers see", () => {
    expect(toGaItem(item())).toMatchObject({
      item_id: "i1",
      item_name: "موتور باب",
      item_category: "أبواب",
      item_brand: "Fermator",
      quantity: 1,
    });
  });

  it("omits the price of an unpriced item so GA does not average in zeros", () => {
    expect(toGaItem(item()).price).toBeUndefined();
  });

  it("prefers the cart price over the catalogue price", () => {
    expect(toGaItem(item({ finalPrice: 100 }), 2, 90)).toMatchObject({ price: 90, quantity: 2 });
    expect(toGaItem(item({ finalPrice: 100 })).price).toBe(100);
  });

  it("falls back to English names when Arabic is missing", () => {
    const g = toGaItem(item({ nameAr: undefined, category: { id: "c", name: "Doors" } }));
    expect(g.item_name).toBe("Door Motor");
    expect(g.item_category).toBe("Doors");
  });
});
