import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { MEDIA, PLACEHOLDER_IDS, media } from "./media";

const pub = (p: string) => path.resolve(__dirname, "../public", p.replace(/^\//, ""));

describe("media manifest", () => {
  it("every still exists, is webp, and has bilingual alt", () => {
    for (const [id, m] of Object.entries(MEDIA)) {
      expect(existsSync(pub(m.src)), id).toBe(true);
      expect(m.src.endsWith(".webp"), id).toBe(true);
      expect(m.src, id).toBe(`/media/${id}.webp`);
      expect(m.alt.ar && m.alt.en, id).toBeTruthy();
    }
  });

  it("keeps every still within the weight budget", () => {
    for (const [id, m] of Object.entries(MEDIA)) {
      expect(statSync(pub(m.src)).size, id).toBeLessThanOrEqual(400 * 1024);
    }
  });

  it("lists every placeholder in CREDITS.md as temporary", () => {
    const credits = readFileSync(pub("/media/CREDITS.md"), "utf8");
    for (const id of PLACEHOLDER_IDS) {
      const line = credits.split("\n").find((l) => l.includes(`\`${id}\``));
      expect(line, id).toBeTruthy();
      expect(line, id).toMatch(/TEMPORARY placeholder/);
    }
  });

  it("picks the alt text by locale", () => {
    expect(media("hero", "ar").alt).toBe(MEDIA.hero.alt.ar);
    expect(media("hero", "en").alt).toBe(MEDIA.hero.alt.en);
  });
});
