import { describe, expect, it } from "vitest";
import { pendingAnswerHref } from "./pending-answers";

const base = { title: "t", dueAt: "2026-12-07T10:00:00.000Z" };

describe("pendingAnswerHref", () => {
  it("follows the API's site path", () => {
    expect(pendingAnswerHref({ ...base, type: "MARKET_DEAL", id: "r1", link: "/market/requests/r1#deal" })).toBe("/market/requests/r1#deal");
  });
  it("never follows an absolute or protocol-relative link", () => {
    expect(pendingAnswerHref({ ...base, type: "MARKET_DEAL", id: "r1", link: "https://evil.example" })).toBe("/market/requests/r1#deal");
    expect(pendingAnswerHref({ ...base, type: "USED_DEAL", id: "x", link: "//evil.example" })).toBe("/used/contacts");
  });
  it("falls back to the inbox for an unknown type without a link", () => {
    expect(pendingAnswerHref({ ...base, type: "RATE_PROVIDER", id: "x", link: "" })).toBe("/notifications");
  });
});
