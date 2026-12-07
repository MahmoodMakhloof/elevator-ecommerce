import { describe, expect, it } from "vitest";
import { readSupportRef, refCategory, supportHref } from "./support-ref";

const ID = "0b7c6a1e-1f2a-4c3d-9e8f-123456789abc";

describe("support ref", () => {
  it("round-trips a ref through the link", () => {
    const href = supportHref("ORDER", ID, "ORD-1001");
    expect(href.startsWith("/support/new?")).toBe(true);
    expect(readSupportRef(href.slice(href.indexOf("?")))).toEqual({ type: "ORDER", id: ID, label: "ORD-1001" });
  });
  it("ignores unknown types and malformed ids", () => {
    expect(readSupportRef(`?refType=NOPE&refId=${ID}`)).toBeNull();
    expect(readSupportRef("?refType=ORDER&refId=abc")).toBeNull();
    expect(readSupportRef("")).toBeNull();
  });
  it("suggests a category", () => {
    expect(refCategory("CABIN_ORDER")).toBe("Order Issue");
    expect(refCategory("JOB")).toBe("Other");
  });
});
