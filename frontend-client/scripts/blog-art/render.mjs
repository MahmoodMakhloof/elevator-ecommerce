#!/usr/bin/env node
/**
 * Blog editorial art → public/images/blog/*.webp
 *
 *   node scripts/blog-art/render.mjs            # render everything
 *   node scripts/blog-art/render.mjs cost       # only files whose name contains "cost"
 *
 * Two kinds of source, both hand-authored SVG so the art is original (no
 * supplier photos, no watermarks) and reproducible:
 *
 *  - covers/<name>.mjs   → `export default { kicker, lines, art }`, wrapped in
 *                          the shared 1600×900 cover template below, so every
 *                          article card looks like one family.
 *  - diagrams/<name>.svg → complete in-article illustrations (any size, 1200px
 *                          wide recommended), rendered as-is.
 *
 * Palette (keep to it): navy #0b1426 / #13213b / #1c2f52, steel #8fa3bf /
 * #c9d4e3, amber accent #f5b544, success #3ecf8e, danger #ff6b6b, text #ffffff.
 * Arabic text: font-family="Geeza Pro" (renders with correct shaping here);
 * right-to-left text uses direction="rtl" with text-anchor="start" at the
 * right-hand x coordinate.
 *
 * Renders happen on a developer machine and the .webp output is committed —
 * the production image never runs this.
 */
import { readdir, mkdir } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, "../../public/images/blog");
const filter = process.argv[2] ?? "";

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Shared cover template. Text column on the right (RTL), illustration area on
 * the left: `art` is an SVG fragment drawn inside a 760×900 box whose origin
 * is the top-left of the canvas.
 */
export function coverSvg({ kicker, lines, art }) {
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 3) {
    throw new Error("cover needs 1–3 title lines");
  }
  const size = lines.length === 3 ? 66 : 76;
  const lineGap = size * 1.35;
  const firstY = 450 - ((lines.length - 1) * lineGap) / 2 + 20;
  const title = lines
    .map(
      (l, i) =>
        `<text x="1500" y="${firstY + i * lineGap}" direction="rtl" text-anchor="start" font-family="Geeza Pro" font-weight="700" font-size="${size}" fill="#ffffff">${esc(l)}</text>`,
    )
    .join("\n  ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#13213b"/>
      <stop offset="1" stop-color="#0b1426"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.25" cy="0.5" r="0.55">
      <stop offset="0" stop-color="#f5b544" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#f5b544" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="#8fa3bf" stroke-opacity="0.06" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1600" height="900" fill="url(#bg)"/>
  <rect width="1600" height="900" fill="url(#grid)"/>
  <rect width="1600" height="900" fill="url(#glow)"/>
  <g>${art}</g>
  <rect x="1440" y="${firstY - size - 70}" width="60" height="8" rx="4" fill="#f5b544"/>
  <text x="1500" y="${firstY - size - 90}" direction="rtl" text-anchor="start" font-family="Geeza Pro" font-weight="700" font-size="34" fill="#f5b544">${esc(kicker)}</text>
  ${title}
  <text x="1500" y="840" direction="rtl" text-anchor="start" font-family="Geeza Pro" font-weight="700" font-size="30" fill="#8fa3bf">مونترا · montralift.com</text>
</svg>`;
}

async function render(svg, name, width) {
  const file = path.join(outDir, `${name}.webp`);
  await sharp(Buffer.from(svg), { density: 144 })
    .resize({ width })
    .webp({ quality: 82 })
    .toFile(file);
  const { size } = await (await import("node:fs/promises")).stat(file);
  console.log(`✓ ${path.relative(process.cwd(), file)} (${Math.round(size / 1024)} KB)`);
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const coverDir = path.join(here, "covers");
  const diagramDir = path.join(here, "diagrams");

  for (const f of (await readdir(coverDir)).filter((f) => f.endsWith(".mjs"))) {
    const name = f.replace(/\.mjs$/, "");
    if (filter && !name.includes(filter)) continue;
    const mod = await import(pathToFileURL(path.join(coverDir, f)).href);
    await render(coverSvg(mod.default), name, 1600);
  }

  const { readFile } = await import("node:fs/promises");
  for (const f of (await readdir(diagramDir)).filter((f) => f.endsWith(".svg"))) {
    const name = f.replace(/\.svg$/, "");
    if (filter && !name.includes(filter)) continue;
    await render(await readFile(path.join(diagramDir, f)), name, 1200);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
