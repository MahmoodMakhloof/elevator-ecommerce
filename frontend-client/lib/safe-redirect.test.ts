import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./safe-redirect";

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
