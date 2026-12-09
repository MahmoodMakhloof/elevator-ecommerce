import { describe, expect, it } from "vitest";
import { faultRequestHref, readFaultPrefill } from "./request";

// Fake fixtures only (TEST-BRAND / X-00).
describe("fault-code part request link", () => {
  it("round-trips the part, brand, category and the model/code note", () => {
    const href = faultRequestHref({ brand: "TEST-BRAND", model: "TM-1", version: "v2", code: "X-00", part: "كارت تجريبي", categoryId: "cat-1" });
    expect(href.startsWith("/market?from=fault&")).toBe(true);
    const p = readFaultPrefill(href.split("?")[1]);
    expect(p).toEqual({
      title: "كارت تجريبي",
      brand: "TEST-BRAND",
      categoryId: "cat-1",
      description: "للكنترول/الانفرتر: TEST-BRAND TM-1 v2. كود العطل الظاهر: X-00.",
    });
  });

  it("defaults the title to the board and drops a bad category id", () => {
    const p = readFaultPrefill(faultRequestHref({ brand: "B", model: "M", code: "1", categoryId: "x y" }).split("?")[1]);
    expect(p?.title).toBe("قطعة لـ B M");
    expect(p?.categoryId).toBe("");
  });

  it("ignores other /market links", () => {
    expect(readFaultPrefill("from=item&title=x")).toBeNull();
    expect(readFaultPrefill("from=fault")).toBeNull();
  });
});
