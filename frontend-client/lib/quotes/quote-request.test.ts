import { describe, expect, it } from "vitest";
import { cartNeedsQuote, lineNeedsQuote } from "./quote-request";

describe("unpriced cart lines", () => {
  it("a line without a positive price needs quotes", () => {
    expect(lineNeedsQuote({ price: 0 })).toBe(true);
    expect(lineNeedsQuote({ price: -1 })).toBe(true);
    expect(lineNeedsQuote({ price: Number.NaN })).toBe(true);
    expect(lineNeedsQuote({ price: 10 })).toBe(false);
  });

  it("the cart needs quotes when one line has no price", () => {
    expect(cartNeedsQuote([{ price: 100 }, { price: 50 }])).toBe(false);
    expect(cartNeedsQuote([{ price: 100 }, { price: 0 }])).toBe(true);
    expect(cartNeedsQuote([])).toBe(false);
  });
});
