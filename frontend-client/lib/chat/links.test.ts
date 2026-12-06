import { describe, expect, it } from "vitest";
import { cardHref, safeWhatsappUrl, telHref } from "./links";

describe("assistant card links", () => {
  it("opens same-site paths and the trader portal; never other origins", () => {
    expect(cardHref({ web: "/orders/o1", app: "/shop/orders/o1" })).toBe("/orders/o1");
    expect(cardHref({ portal: "/dashboard/market/r1" })).toMatch(/^https:\/\/.+\/dashboard\/market\/r1$/);
    expect(cardHref({ web: "//evil.example/x" })).toBeNull();
    expect(cardHref({ web: "https://evil.example" })).toBeNull();
    expect(cardHref(undefined)).toBeNull();
  });

  it("only WhatsApp https links and dialable numbers", () => {
    expect(safeWhatsappUrl("https://wa.me/201001234567")).toBe("https://wa.me/201001234567");
    expect(safeWhatsappUrl("javascript:alert(1)")).toBeNull();
    expect(telHref("+20 100 123 4567")).toBe("tel:+201001234567");
    expect(telHref("12")).toBeNull();
  });
});
