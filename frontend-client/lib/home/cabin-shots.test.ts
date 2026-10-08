import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CABIN_SHOTS } from "./cabin-shots";

/**
 * The home page's studio section shows one photo per style chip. A missing
 * file or an empty label is a blank panel on the busiest page in the site,
 * so the manifest is checked against the files actually shipped in public/.
 */
describe("CABIN_SHOTS", () => {
  it("has one photo per style chip with both labels", () => {
    expect(CABIN_SHOTS.length).toBeGreaterThanOrEqual(3);
    for (const shot of CABIN_SHOTS) {
      expect(shot.id).toMatch(/^[a-z-]+$/);
      expect(shot.label.ar.trim()).not.toBe("");
      expect(shot.label.en.trim()).not.toBe("");
      expect(shot.alt.ar.trim()).not.toBe("");
      expect(shot.alt.en.trim()).not.toBe("");
      expect(shot.width).toBeGreaterThan(0);
      expect(shot.height).toBeGreaterThan(0);
    }
  });

  it("uses unique ids", () => {
    const ids = CABIN_SHOTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("points at files that exist under public/", () => {
    for (const shot of CABIN_SHOTS) {
      expect(shot.src.startsWith("/media/")).toBe(true);
      const file = path.join(__dirname, "..", "..", "public", shot.src);
      expect(existsSync(file), `${shot.src} is missing from public/`).toBe(true);
    }
  });
});
