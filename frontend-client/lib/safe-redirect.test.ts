import { describe, expect, it } from "vitest";
import { readAuthTarget, safeRedirectPath } from "./safe-redirect";

const ORIGIN = "https://montralift.com";

describe("safeRedirectPath", () => {
  it("keeps same-origin paths with query and hash", () => {
    expect(safeRedirectPath("/checkout", ORIGIN)).toBe("/checkout");
    expect(safeRedirectPath("/items?cat=1#top", ORIGIN)).toBe("/items?cat=1#top");
    expect(safeRedirectPath("/design-cabin/review", ORIGIN)).toBe("/design-cabin/review");
  });

  it("rejects empty targets", () => {
    expect(safeRedirectPath(null, ORIGIN)).toBeNull();
    expect(safeRedirectPath("", ORIGIN)).toBeNull();
  });

  it.each([
    "//evil.com",
    "/\\evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r/evil.com",
    " /evil",
    "/\u00a0/evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "evil.com",
    "\\\\evil.com",
  ])("rejects %j", (target) => {
    expect(safeRedirectPath(target, ORIGIN)).toBeNull();
  });
});

describe("readAuthTarget", () => {
  it("knows a page that needs an account from one the header left", () => {
    expect(readAuthTarget("?redirect=/checkout", ORIGIN)).toEqual({ path: "/checkout", required: true, query: "?redirect=%2Fcheckout" });
    expect(readAuthTarget("?next=%2Fitems%3Fq%3Ddoor", ORIGIN)).toEqual({ path: "/items?q=door", required: false, query: "?next=%2Fitems%3Fq%3Ddoor" });
  });

  it("goes home without a target or with an unsafe one", () => {
    for (const search of ["", "?redirect=//evil.com", "?next=https://evil.com"]) {
      expect(readAuthTarget(search, ORIGIN)).toEqual({ path: null, required: false, query: "" });
    }
  });
});
