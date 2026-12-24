import { test } from "node:test";
import assert from "node:assert/strict";
import { contentBox, fitBox, hasBackground, inkOver, lightness } from "../geometry";

/** A transparent picture with some painted pixels. */
function picture(w: number, h: number, painted: Array<[number, number, number]>) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (const [x, y, alpha] of painted) d[(y * w + x) * 4 + 3] = alpha;
  return d;
}

test("contentBox finds the product and ignores a faint shadow", () => {
  const d = picture(10, 8, [[2, 1, 255], [6, 5, 255], [9, 7, 10]]);
  assert.deepEqual(contentBox(d, 10, 8), { x: 2, y: 1, w: 5, h: 5 });
  assert.equal(contentBox(picture(4, 4, []), 4, 4), null);
});

test("fitBox centres the product with the same margin on its long side", () => {
  assert.deepEqual(fitBox({ w: 200, h: 100 }, 1000, 0.1), { x: 100, y: 300, w: 800, h: 400 });
  assert.deepEqual(fitBox({ w: 50, h: 50 }, 1000, 0), { x: 0, y: 0, w: 1000, h: 1000 });
});

test("hasBackground sees painted corners, not a product that touches one", () => {
  const all = picture(4, 4, [[0, 0, 255], [3, 0, 255], [0, 3, 255], [3, 3, 255]]);
  assert.equal(hasBackground(all, 4, 4), true);
  assert.equal(hasBackground(picture(4, 4, [[0, 0, 255], [1, 1, 255]]), 4, 4), false);
});

test("the watermark is white on dark parts and navy on light ones", () => {
  assert.deepEqual(inkOver(0.1).rgb, [255, 255, 255]);
  assert.deepEqual(inkOver(0.95).rgb, [10, 40, 96]);
  const middle = inkOver(0.47).rgb[0];
  assert.ok(middle > 100 && middle < 165);
  assert.ok(lightness(255, 255, 255) > 0.99 && lightness(0, 0, 0) === 0);
});
