import { describe, expect, it } from "vitest";
import { currencyOfCommerce } from "./store-currency";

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
