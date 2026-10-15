import { describe, expect, it } from "vitest";
import { jitterOffsets, MAX_PHOTO_SIDE, photoSize, reflectorTextureSize, tilePlan } from "./render-math";

describe("photo sizes", () => {
  it("4K is UHD, upright for a portrait view", () => {
    expect(photoSize("4k", { width: 856, height: 744 })).toEqual({ width: 3840, height: 2160 });
    expect(photoSize("4k", { width: 390, height: 464 })).toEqual({ width: 2160, height: 3840 });
  });

  it("2× doubles the view, within the cap", () => {
    expect(photoSize("2x", { width: 856, height: 744 })).toEqual({ width: 1712, height: 1488 });
    const huge = photoSize("2x", { width: 3000, height: 1000 });
    expect(huge.width).toBe(MAX_PHOTO_SIDE);
    expect(huge.height).toBe(Math.round((1000 * MAX_PHOTO_SIDE) / 3000));
  });
});

describe("tiles", () => {
  it("cover the image exactly, none larger than the limit", () => {
    const tiles = tilePlan(3840, 2160, 2048);
    expect(tiles).toHaveLength(4);
    const area = tiles.reduce((a, t) => a + t.width * t.height, 0);
    expect(area).toBe(3840 * 2160);
    for (const t of tiles) {
      expect(t.width).toBeLessThanOrEqual(2048);
      expect(t.height).toBeLessThanOrEqual(2048);
    }
    expect(tiles[3]).toMatchObject({ x: 1920, y: 1080, width: 1920, height: 1080 });
  });

  it("are a single tile when the image fits", () => {
    expect(tilePlan(1712, 1488, 2048)).toEqual([{ x: 0, y: 0, width: 1712, height: 1488 }]);
  });
});

describe("supersampling", () => {
  it("starts at the pixel centre and stays within the pixel", () => {
    const offsets = jitterOffsets(8);
    expect(offsets[0]).toEqual([0, 0]);
    for (const [x, y] of offsets) {
      expect(Math.abs(x)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(y)).toBeLessThanOrEqual(0.5);
    }
    expect(new Set(offsets.map((o) => o.join())).size).toBe(8);
  });
});

describe("mirror resolution", () => {
  it("follows the screen's aspect, capped lower on phones", () => {
    expect(reflectorTextureSize(2000, 1000, false)).toEqual({ width: 1024, height: 512 });
    expect(reflectorTextureSize(2000, 1000, true)).toEqual({ width: 512, height: 256 });
    expect(reflectorTextureSize(600, 400, false)).toEqual({ width: 600, height: 400 });
    expect(reflectorTextureSize(50, 20, true)).toEqual({ width: 128, height: 128 });
  });
});
