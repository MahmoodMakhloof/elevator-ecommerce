import { describe, expect, it } from "vitest";
import { buildOffer, emptyForm, formFromOffer, parsePrice, type LinkLine } from "./trader-link";

const line = (no: number): LinkLine => ({ no, name: `قطعة ${no}`, quantity: 1, unit: null, brand: null, partNumber: null, notes: null });
const one = { lineCount: 1, lines: [line(1)] };
const three = { lineCount: 3, lines: [line(1), line(2), line(3)] };

describe("parsePrice", () => {
  it("reads Latin, Arabic-Indic and separators; refuses junk and non-positive", () => {
    expect(parsePrice("1200")).toBe(1200);
    expect(parsePrice("1,200.5")).toBe(1200.5);
    expect(parsePrice("١٢٠٠")).toBe(1200);
    expect(parsePrice("١٢٫٥")).toBe(12.5);
    expect(parsePrice("0")).toBeNull();
    expect(parsePrice("-5")).toBeNull();
    expect(parsePrice("abc")).toBeNull();
    expect(parsePrice("")).toBeNull();
  });
});

describe("buildOffer", () => {
  it("single line: one price as options, available now = 0 days", () => {
    const r = buildOffer(one, { ...emptyForm(), prices: { 1: "850" } });
    expect(r).toEqual({ ok: true, payload: { options: [{ label: "", price: 850 }], deliveryDays: 0 } });
  });

  it("needs X days, with a note", () => {
    const r = buildOffer(one, { ...emptyForm(), prices: { 1: "850" }, availability: "days", days: "٣", note: "  استيراد  " });
    expect(r).toEqual({ ok: true, payload: { options: [{ label: "", price: 850 }], deliveryDays: 3, note: "استيراد" } });
  });

  it("several lines: only the priced ones go out (a partial offer), with their notes", () => {
    const r = buildOffer(three, { ...emptyForm(), prices: { 1: "100", 3: "300" }, notes: { 3: "بديل" } });
    expect(r).toEqual({ ok: true, payload: { lines: [{ line: 1, unitPrice: 100 }, { line: 3, unitPrice: 300, note: "بديل" }], deliveryDays: 0 } });
  });

  it("refuses no price, a bad price and bad days", () => {
    expect(buildOffer(one, emptyForm())).toEqual({ ok: false, error: "NO_PRICE" });
    expect(buildOffer(one, { ...emptyForm(), prices: { 1: "x" } })).toEqual({ ok: false, error: "BAD_PRICE" });
    expect(buildOffer(three, { ...emptyForm(), prices: { 1: "5", 2: "-1" } })).toEqual({ ok: false, error: "BAD_PRICE" });
    expect(buildOffer(one, { ...emptyForm(), prices: { 1: "5" }, availability: "days", days: "0" })).toEqual({ ok: false, error: "BAD_DAYS" });
    expect(buildOffer(one, { ...emptyForm(), prices: { 1: "5" }, availability: "days", days: "400" })).toEqual({ ok: false, error: "BAD_DAYS" });
  });
});

describe("formFromOffer", () => {
  it("restores a sent offer for the edit window", () => {
    const f = formFromOffer({ ...three, myOffer: { deliveryDays: 2, note: "ok", lineItems: [{ line: 2, unitPrice: 50, note: "x" }] } });
    expect(f).toEqual({ prices: { 2: "50" }, notes: { 2: "x" }, availability: "days", days: "2", note: "ok" });
    const g = formFromOffer({ ...one, myOffer: { deliveryDays: 0, options: [{ label: "", price: 99 }] } });
    expect(g.prices).toEqual({ 1: "99" });
    expect(g.availability).toBe("now");
  });
});
