import { describe, expect, it } from "vitest";
import { currencyOfCommerce, storeCurrencyCountry } from "./store-currency";

describe("currencyOfCommerce", () => {
  it("reads the country currency, upper-cased", () => {
    expect(currencyOfCommerce({ currency: "sar" })).toBe("SAR");
    expect(currencyOfCommerce({ currency: "EGP" })).toBe("EGP");
  });
  it("falls back to EGP only when the answer has no usable code", () => {
    expect(currencyOfCommerce(null)).toBe("EGP");
    expect(currencyOfCommerce({})).toBe("EGP");
    expect(currencyOfCommerce({ currency: "pounds" })).toBe("EGP");
    expect(currencyOfCommerce({ currency: "" }, "USD")).toBe("USD");
  });
});

describe("storeCurrencyCountry", () => {
  it("uses the customer's country only where the store sells", () => {
    expect(storeCurrencyCountry({ available: true, countryCode: "eg" })).toBe("EG");
    // Browsing from a non-store country: catalogue prices stay in the store's currency (EGP).
    expect(storeCurrencyCountry({ available: false, countryCode: "SA" })).toBeNull();
    expect(storeCurrencyCountry({ available: true, countryCode: null })).toBeNull();
  });
});
