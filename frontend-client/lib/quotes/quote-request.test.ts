import { describe, expect, it } from "vitest";
import {
  EMPTY_QUOTE_FORM,
  cartNeedsQuote,
  mapsLink,
  offeredPaymentPreferences,
  quoteLink,
  quoteRequestSchema,
  readSavedQuotes,
  saveQuote,
  toQuoteRequestPayload,
  tokenFromHash,
} from "./quote-request";

const form = {
  ...EMPTY_QUOTE_FORM,
  contactName: " محمود ",
  phone: "+20 ١٠١ ٢٣٤ ٥٦٧٨",
  governorate: "القاهرة",
  address: "12 شارع عباس العقاد",
};

describe("quote requests", () => {
  it("turns the whole cart into a quote when one line has no price", () => {
    expect(cartNeedsQuote([{ price: 100 }, { price: 50 }])).toBe(false);
    expect(cartNeedsQuote([{ price: 100 }, { price: 0 }])).toBe(true);
    expect(cartNeedsQuote([])).toBe(false);
  });

  it("builds the request body: summed lines, normalised phone, no empty optionals", () => {
    const body = toQuoteRequestPayload(
      [
        { item: { id: "a" }, quantity: 2 },
        { item: { id: "b" }, quantity: 1 },
        { item: { id: "a" }, quantity: 3 },
      ],
      form
    );
    expect(body).toEqual({
      items: [
        { itemId: "a", quantity: 5 },
        { itemId: "b", quantity: 1 },
      ],
      contactName: "محمود",
      phone: "01012345678",
      email: undefined,
      governorate: "القاهرة",
      city: undefined,
      address: "12 شارع عباس العقاد",
      locationUrl: undefined,
      notes: undefined,
      paymentPreference: "BANK_TRANSFER",
      website: "",
    });
  });

  it("validates the form like the backend", () => {
    expect(quoteRequestSchema.safeParse(form).success).toBe(true);
    const bad = quoteRequestSchema.safeParse({ ...form, phone: "0223456789", address: "x", locationUrl: "javascript:x" });
    expect(bad.success).toBe(false);
    const codes = bad.success ? [] : bad.error.issues.map((i) => i.message);
    expect(codes).toEqual(expect.arrayContaining(["phone", "address", "url"]));
  });

  it("keeps the link token in the fragment", () => {
    const token = "abcDEF123_-abcDEF123_-abcDEF12";
    expect(quoteLink(token)).toBe(`/quote/track#t=${token}`);
    expect(tokenFromHash(`#t=${token}`)).toBe(token);
    expect(tokenFromHash("#t=short")).toBeNull();
    expect(tokenFromHash("")).toBeNull();
  });

  it("writes a maps link from a location", () => {
    expect(mapsLink(30.0444196, 31.2357116)).toBe("https://maps.google.com/?q=30.044420,31.235712");
  });

  it("remembers requests sent from this browser, newest first, without duplicates", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    saveQuote(storage, { reference: "QR-A", token: "t1", createdAt: "1" });
    saveQuote(storage, { reference: "QR-B", token: "t2", createdAt: "2" });
    saveQuote(storage, { reference: "QR-A", token: "t1", createdAt: "3" });
    expect(readSavedQuotes(storage).map((q) => q.reference)).toEqual(["QR-A", "QR-B"]);
    expect(readSavedQuotes({ getItem: () => "not json" })).toEqual([]);
    expect(readSavedQuotes(undefined)).toEqual([]);
  });

  it("offers a deposit only while deposits are switched on", () => {
    expect(offeredPaymentPreferences(false)).toEqual(["BANK_TRANSFER", "INSTAPAY"]);
    expect(offeredPaymentPreferences(true)).toEqual(["BANK_TRANSFER", "INSTAPAY", "DEPOSIT"]);
  });
});
