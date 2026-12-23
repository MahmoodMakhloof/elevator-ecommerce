import { describe, expect, it } from "vitest";
import { bestOfferId, dealAskHours, eta, formatClock, offerIsPro, offerKm, offerPrice, priceSpread, savedContact, sortOffers } from "./offers";
import type { PartOffer } from "./types";

const o = (id: string, price: number, extra: Partial<PartOffer> = {}, rating = 4): PartOffer =>
  ({
    id,
    options: [],
    minPrice: price,
    total: price,
    currency: "EGP",
    isAgent: null,
    origin: null,
    warrantyMonths: null,
    deliveryDays: null,
    note: null,
    validUntil: "2030-01-01",
    status: "ACTIVE",
    createdAt: "2026-12-01",
    contacted: false,
    myReview: null,
    trader: { id: `t${id}`, companyName: id, logo: null, rating, isVerified: true, countryCode: "EG", city: null },
    ...extra,
  }) as PartOffer;

describe("offers helpers", () => {
  it("prices by total, falling back to minPrice", () => {
    expect(offerPrice({ total: 80, minPrice: 90 })).toBe(80);
    expect(offerPrice({ total: undefined, minPrice: "4150" })).toBe(4150);
  });

  it("reads the optional PRO and distance fields", () => {
    expect(offerIsPro({})).toBe(false);
    expect(offerIsPro({ proPrice: true })).toBe(true);
    expect(offerIsPro({ proPrice: false })).toBe(false);
    expect(offerIsPro({ pro: true })).toBe(true);
    expect(offerIsPro({ isPro: true })).toBe(true);
    expect(offerKm({})).toBeNull();
    expect(offerKm({ distanceKm: 3.2 })).toBe(3.2);
  });

  it("sorts active offers by price, rating or distance; expired last", () => {
    const list = [o("a", 5100, {}, 4.4), o("b", 4150, { distanceKm: 8 }, 4.8), o("c", 4700, { distanceKm: 3, status: "EXPIRED" }, 4.9), o("d", 4300, { distanceKm: 2 }, 4.6)];
    expect(sortOffers(list, "price").map((x) => x.id)).toEqual(["b", "d", "a", "c"]);
    expect(sortOffers(list, "rating").map((x) => x.id)).toEqual(["b", "d", "a", "c"]);
    expect(sortOffers(list, "distance").map((x) => x.id)).toEqual(["d", "b", "a", "c"]);
  });

  it("finds the spread and the best offer among active ones", () => {
    const list = [o("a", 4150), o("b", 5100), o("c", 3000, { status: "EXPIRED" })];
    expect(priceSpread(list)).toBe(950);
    expect(priceSpread([o("a", 10)])).toBeNull();
    expect(bestOfferId(list)).toBe("a");
    expect(bestOfferId([])).toBeNull();
  });

  it("sorts by delivery time, offers without one last", () => {
    const list = [o("a", 100), o("b", 300, { deliveryDays: 1 }), o("c", 200, { deliveryDays: 3 }), o("d", 250, { deliveryDays: 1 })];
    expect(sortOffers(list, "delivery").map((x) => x.id)).toEqual(["d", "b", "c", "a"]);
  });

  it("an offer that leaves lines out is not the cheapest while a full one exists", () => {
    const part = { coverage: { priced: 2, of: 3, full: false } };
    const full = { coverage: { priced: 3, of: 3, full: true } };
    const list = [o("a", 900, part), o("b", 1500, full), o("c", 1400, full)];
    expect(bestOfferId(list)).toBe("c");
    expect(sortOffers(list, "price").map((x) => x.id)).toEqual(["c", "b", "a"]);
    expect(priceSpread(list)).toBe(100);
    // Nobody priced everything: compare what there is.
    expect(bestOfferId([o("a", 900, part), o("b", 700, part)])).toBe("b");
    // A single-part request has a coverage of 1 of 1: never partial.
    expect(bestOfferId([o("a", 900, { coverage: { priced: 1, of: 1, full: true } }), o("b", 950)])).toBe("a");
  });

  it("describes availability and the deal-ask delay", () => {
    expect(eta(0)).toEqual({ days: 0, fast: true });
    expect(eta(2)).toEqual({ days: 2, fast: false });
    expect(eta(null)).toBeNull();
    expect(dealAskHours({ dealAskDelayMs: 86_400_000 })).toBe(24);
    expect(dealAskHours({ dealAskAt: new Date(10 * 3_600_000).toISOString() }, 0)).toBe(10);
    expect(dealAskHours({})).toBeNull();
  });

  it("formats opening times as 12-hour clocks", () => {
    expect(formatClock("21:00", true)).toBe("9 م");
    expect(formatClock("09:30", true)).toBe("9:30 ص");
    expect(formatClock("00:00", false)).toBe("12 AM");
    expect(formatClock("12:00", false)).toBe("12 PM");
  });
});

describe("savedContact", () => {
  it("is null before a reveal and builds the sheet data from offers[].contact after", () => {
    const base = o("a", 100);
    expect(savedContact({ ...base, contact: null })).toBeNull();
    const k = savedContact({
      ...base,
      contactMasked: false,
      note: "call me",
      contact: { phone: "+201", whatsapp: "201", whatsappUrl: "https://wa.me/201", address: "Cairo", openingStatus: null },
    })!;
    expect(k.phone).toBe("+201");
    expect(k.trader.address).toBe("Cairo");
    expect(k.trader.openingStatus).toBeNull();
    expect(k.note).toBe("call me");
  });
});
