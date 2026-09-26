import { describe, expect, it } from "vitest";
import { exportFilename } from "./download";

describe("exportFilename", () => {
  it("slugifies the name and appends the local yyyymmdd date", () => {
    const now = new Date(2026, 8, 27); // 2026-09-27 local
    expect(exportFilename("My Cabin Design", "dxf", now)).toBe("montra-cabin-my-cabin-design-20260927.dxf");
  });

  it("falls back to 'design' for an Arabic (non-ASCII) name", () => {
    const now = new Date(2026, 8, 27);
    expect(exportFilename("كابينة فاخرة", "svg", now)).toBe("montra-cabin-design-20260927.svg");
  });

  it("falls back to 'design' for an empty name", () => {
    const now = new Date(2026, 0, 5);
    expect(exportFilename("", "dxf", now)).toBe("montra-cabin-design-20260105.dxf");
  });

  it("pads single-digit months and days", () => {
    const now = new Date(2026, 0, 5); // Jan 5
    expect(exportFilename("x", "svg", now)).toBe("montra-cabin-x-20260105.svg");
  });
});
