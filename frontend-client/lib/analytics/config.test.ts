import { describe, expect, it } from "vitest";
import { CONVERSION_EVENTS } from "./config";

describe("conversion events", () => {
  it("uses GA4-safe snake_case names", () => {
    // GA4 silently drops events with spaces, hyphens or a leading digit, and
    // the failure is invisible until a report comes back empty.
    for (const name of Object.values(CONVERSION_EVENTS)) {
      expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(name.length).toBeLessThanOrEqual(40);
    }
  });

  it("defines no duplicate event names", () => {
    const names = Object.values(CONVERSION_EVENTS);
    expect(new Set(names).size).toBe(names.length);
  });
});
