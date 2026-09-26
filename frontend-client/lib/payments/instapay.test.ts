import { describe, expect, it } from "vitest";
import { isValidInstapayLink } from "./instapay";

describe("isValidInstapayLink", () => {
  it("accepts real InstaPay links", () => {
    expect(isValidInstapayLink("https://ipn.eg/S/montra/instapay/AbC123")).toBe(true);
    expect(isValidInstapayLink("https://pay.instapay.com.eg/montra")).toBe(true);
  });

  it.each([
    "",
    "http://ipn.eg/S/x",
    "javascript:alert(1)",
    "https://ipn.eg.evil.com/x",
    "https://ipn.eg@evil.com/x",
    "https://ipn.eg:8443/x",
    "https://notinstapay.com.eg/x",
  ])("never renders %s as a pay button", (url) => {
    expect(isValidInstapayLink(url)).toBe(false);
  });
});
