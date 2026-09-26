/**
 * Standalone SVG string writer for a cabin drawing `Sheet` (see ../drawings.ts).
 *
 * Used both for the SVG download and for the print page, so the output must
 * be self-contained: xmlns declared, a white background, no external
 * stylesheet or font dependency (font-family: sans-serif).
 *
 * Sheet coordinates are CAD convention (mm, y-up) and are NOT normalised to
 * (0,0) — see the Task 9 controller ruling. The viewBox is therefore always
 * computed from `sheetBounds(sheet)`, never from `0 0 sheet.width
 * sheet.height`, so content with negative x/y is never clipped.
 *
 * CAD is y-up; SVG is y-down. Every point is reflected through the sheet's
 * own vertical mid-line (`flipY(y) = minY + maxY - y`) so the picture reads
 * exactly as it would on paper (up stays up) while numerically sitting in
 * SVG's y-down space. Because this is a reflection about a horizontal line,
 * not a general mirror, a CCW arc sweep in CAD space stays a "sweep-flag 0"
 * (counter-clockwise) arc on screen, and a CCW text rotation becomes
 * `rotate(-deg)` in SVG's clockwise-positive convention.
 */
import { sheetBounds, type Prim, type Sheet } from "../drawings";

const DEFAULT_STROKE = "#000000";
/** Line weight in mm — a visually reasonable default at cabin-drawing scale. */
const STROKE_WIDTH_MM = 4;

function num(n: number): string {
  let v = Number.isFinite(n) ? n : 0;
  v = Math.round(v * 1000) / 1000;
  if (Object.is(v, -0)) v = 0;
  return String(v);
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function toSvgString(sheet: Sheet, opts?: { stroke?: string }): string {
  const stroke = opts?.stroke ?? DEFAULT_STROKE;
  const b = sheetBounds(sheet);
  const width = b.maxX - b.minX;
  const height = b.maxY - b.minY;
  const k = b.minY + b.maxY; // reflect through the sheet's vertical mid-line
  const flipY = (y: number) => k - y;

  const parts: string[] = [];
  parts.push(
    `<rect x="${num(b.minX)}" y="${num(b.minY)}" width="${num(width)}" height="${num(height)}" fill="white"/>`,
  );

  for (const p of sheet.prims) {
    parts.push(primToSvg(p, stroke, flipY));
  }

  const viewBox = `${num(b.minX)} ${num(b.minY)} ${num(width)} ${num(height)}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" ` +
    `width="100%" height="100%" preserveAspectRatio="xMidYMid meet" ` +
    `font-family="sans-serif">\n${parts.join("\n")}\n</svg>`
  );
}

function primToSvg(p: Prim, stroke: string, flipY: (y: number) => number): string {
  const sw = num(STROKE_WIDTH_MM);
  switch (p.t) {
    case "line": {
      const dash = p.dash ? ` stroke-dasharray="${num(STROKE_WIDTH_MM * 3)},${num(STROKE_WIDTH_MM * 2)}"` : "";
      return `<line x1="${num(p.x1)}" y1="${num(flipY(p.y1))}" x2="${num(p.x2)}" y2="${num(flipY(p.y2))}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
    }
    case "rect": {
      // Corners flip individually: the flipped rect's top-left is (x, flipY(y+h)).
      const y = flipY(p.y + p.h);
      const fill = p.fill ?? "none";
      return `<rect x="${num(p.x)}" y="${num(y)}" width="${num(p.w)}" height="${num(p.h)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
    }
    case "arc": {
      const rad = (deg: number) => (deg * Math.PI) / 180;
      const pt = (deg: number): [number, number] => [p.cx + p.r * Math.cos(rad(deg)), flipY(p.cy + p.r * Math.sin(rad(deg)))];
      const [x1, y1] = pt(p.a0);
      const [x2, y2] = pt(p.a1);
      const sweepDeg = ((((p.a1 - p.a0) % 360) + 360) % 360) || 360;
      const largeArc = sweepDeg > 180 ? 1 : 0;
      // CAD's CCW sweep maps to SVG sweep-flag 0 under this y-reflection (see header note).
      const sweepFlag = 0;
      return `<path d="M ${num(x1)} ${num(y1)} A ${num(p.r)} ${num(p.r)} 0 ${largeArc} ${sweepFlag} ${num(x2)} ${num(y2)}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`;
    }
    case "text": {
      const anchor = p.anchor ?? "start";
      const x = p.x;
      const y = flipY(p.y);
      const rotate = -(p.rotate ?? 0);
      const transform = rotate ? ` transform="rotate(${num(rotate)} ${num(x)} ${num(y)})"` : "";
      return `<text x="${num(x)}" y="${num(y)}" font-size="${num(p.size)}" text-anchor="${anchor}" fill="${stroke}"${transform}>${escapeXml(p.text)}</text>`;
    }
  }
}
