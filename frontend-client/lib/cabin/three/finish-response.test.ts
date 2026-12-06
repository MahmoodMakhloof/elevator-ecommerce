import { describe, expect, it } from "vitest";
import { finishResponse } from "./finish-response";

describe("finishResponse", () => {
  it("mirror steel is sharper and brighter than brushed steel", () => {
    const mirror = finishResponse({ finish: "METAL", metalness: 0.9, roughness: 0.12 });
    const brushed = finishResponse({ finish: "METAL", metalness: 0.9, roughness: 0.34 });
    expect(mirror.roughness).toBeLessThan(brushed.roughness);
    expect(mirror.envMapIntensity).toBeGreaterThan(brushed.envMapIntensity);
    expect(mirror.roughness).toBeLessThanOrEqual(0.12);
  });

  it("polished stone reflects more than wood, wood stays matt", () => {
    const marble = finishResponse({ finish: "STONE", metalness: 0, roughness: 0.25 });
    const wood = finishResponse({ finish: "WOOD", metalness: 0, roughness: 0.6 });
    expect(marble.envMapIntensity).toBeGreaterThan(wood.envMapIntensity);
    expect(wood.roughness).toBeGreaterThanOrEqual(0.42);
  });

  it("keeps values in range for any input", () => {
    for (const finish of ["METAL", "GLASS", "STONE", "WOOD", "PAINT", "x"])
      for (const roughness of [-1, 0, 0.5, 2]) {
        const r = finishResponse({ finish, metalness: 0.5, roughness });
        expect(r.roughness).toBeGreaterThanOrEqual(0);
        expect(r.roughness).toBeLessThanOrEqual(1);
        expect(r.envMapIntensity).toBeGreaterThan(0);
      }
  });
});
