/**
 * AutoCAD R12 ASCII DXF writer for a cabin drawing `Sheet` (see ../drawings.ts).
 *
 * R12 (AC1009) is the widest-compatible ASCII DXF dialect: a HEADER, a TABLES
 * section (LTYPE + LAYER), an ENTITIES section, then EOF. Every group is a
 * (code, value) pair, each on its own line, '\n' line endings.
 *
 * Units: millimetres ($INSUNITS 4). Angles: degrees, CCW from +x, matching
 * `Prim`'s arc convention exactly — DXF's own ARC entity uses the same
 * convention, so no angle conversion is needed.
 *
 * `sheetBounds(sheet)` (never `sheet.width/height`, which are extent sizes
 * only — see the Task 9 controller ruling) feeds $EXTMIN/$EXTMAX; DXF itself
 * handles negative coordinates natively.
 *
 * R12 is ASCII-only: TEXT content is stripped of non-ASCII characters, and a
 * label that becomes empty after stripping is skipped entirely (no TEXT
 * entity is emitted for it).
 */
import { sheetBounds, type Layer, type Prim, type Sheet } from "../drawings";

/** ACI colour index per layer. */
const LAYER_COLOR: Record<Layer, number> = {
  CABIN: 7,
  DOORS: 5,
  COP: 3,
  DIMS: 8,
  TEXT: 7,
};

const LAYERS: Layer[] = ["CABIN", "DOORS", "COP", "DIMS", "TEXT"];

/** Format a coordinate/measurement as a finite, non-exponential real with up to 3 decimals. */
function num(n: number): string {
  let v = Number.isFinite(n) ? n : 0;
  v = Math.round(v * 1000) / 1000;
  if (Object.is(v, -0)) v = 0;
  const fixed = v.toFixed(3);
  const trimmed = fixed.replace(/0+$/, "").replace(/\.$/, ".0");
  return trimmed;
}

/** Strip everything outside printable ASCII (R12 TEXT is ASCII-only). */
function asciiText(s: string): string {
  return s.replace(/[^\x20-\x7E]/g, "").trim();
}

/** Group-code / value pairs, each pushed as two array entries (one per line). */
class Writer {
  private out: string[] = [];
  pair(code: number | string, value: string | number): void {
    this.out.push(String(code), typeof value === "number" ? num(value) : value);
  }
  text(): string {
    return this.out.join("\n");
  }
}

function writeHeader(w: Writer, sheet: Sheet): void {
  const b = sheetBounds(sheet);
  w.pair(0, "SECTION");
  w.pair(2, "HEADER");
  w.pair(9, "$ACADVER");
  w.pair(1, "AC1009");
  w.pair(9, "$INSUNITS");
  w.pair(70, "4");
  w.pair(9, "$EXTMIN");
  w.pair(10, b.minX);
  w.pair(20, b.minY);
  w.pair(9, "$EXTMAX");
  w.pair(10, b.maxX);
  w.pair(20, b.maxY);
  w.pair(0, "ENDSEC");
}

function writeTables(w: Writer): void {
  w.pair(0, "SECTION");
  w.pair(2, "TABLES");

  // LTYPE table: CONTINUOUS + DASHED.
  w.pair(0, "TABLE");
  w.pair(2, "LTYPE");
  w.pair(70, "2");
  w.pair(0, "LTYPE");
  w.pair(2, "CONTINUOUS");
  w.pair(70, "0");
  w.pair(3, "Solid line");
  w.pair(72, "65");
  w.pair(73, "0");
  w.pair(40, 0);
  w.pair(0, "LTYPE");
  w.pair(2, "DASHED");
  w.pair(70, "0");
  w.pair(3, "Dashed line");
  w.pair(72, "65");
  w.pair(73, "2");
  w.pair(40, 0.75);
  w.pair(49, 0.5);
  w.pair(74, "0");
  w.pair(49, -0.25);
  w.pair(74, "0");
  w.pair(0, "ENDTAB");

  // LAYER table: the five drawing layers.
  w.pair(0, "TABLE");
  w.pair(2, "LAYER");
  w.pair(70, String(LAYERS.length));
  for (const layer of LAYERS) {
    w.pair(0, "LAYER");
    w.pair(2, layer);
    w.pair(70, "0");
    w.pair(62, String(LAYER_COLOR[layer]));
    w.pair(6, "CONTINUOUS");
  }
  w.pair(0, "ENDTAB");

  w.pair(0, "ENDSEC");
}

/** DXF horizontal-justify code: 0 = left, 1 = center (middle), 2 = right (end). */
function hJustifyCode(anchor: "start" | "middle" | "end" | undefined): string {
  return anchor === "middle" ? "1" : anchor === "end" ? "2" : "0";
}

function writeEntities(w: Writer, prims: Prim[]): void {
  w.pair(0, "SECTION");
  w.pair(2, "ENTITIES");

  for (const p of prims) {
    switch (p.t) {
      case "line": {
        w.pair(0, "LINE");
        w.pair(8, p.layer);
        w.pair(6, p.dash ? "DASHED" : "CONTINUOUS");
        w.pair(10, p.x1);
        w.pair(20, p.y1);
        w.pair(30, 0);
        w.pair(11, p.x2);
        w.pair(21, p.y2);
        w.pair(31, 0);
        break;
      }
      case "rect": {
        const corners: Array<[number, number]> = [
          [p.x, p.y],
          [p.x + p.w, p.y],
          [p.x + p.w, p.y + p.h],
          [p.x, p.y + p.h],
        ];
        for (let i = 0; i < 4; i++) {
          const [x1, y1] = corners[i];
          const [x2, y2] = corners[(i + 1) % 4];
          w.pair(0, "LINE");
          w.pair(8, p.layer);
          w.pair(6, "CONTINUOUS");
          w.pair(10, x1);
          w.pair(20, y1);
          w.pair(30, 0);
          w.pair(11, x2);
          w.pair(21, y2);
          w.pair(31, 0);
        }
        break;
      }
      case "arc": {
        w.pair(0, "ARC");
        w.pair(8, p.layer);
        w.pair(10, p.cx);
        w.pair(20, p.cy);
        w.pair(30, 0);
        w.pair(40, p.r);
        w.pair(50, p.a0);
        w.pair(51, p.a1);
        break;
      }
      case "text": {
        const text = asciiText(p.text);
        if (!text) break; // empty after ASCII-stripping: skip the entity entirely
        w.pair(0, "TEXT");
        w.pair(8, p.layer);
        w.pair(10, p.x);
        w.pair(20, p.y);
        w.pair(30, 0);
        w.pair(40, p.size);
        w.pair(1, text);
        w.pair(50, p.rotate ?? 0);
        const just = hJustifyCode(p.anchor);
        w.pair(72, just);
        // Non-left justification needs a second alignment point (R12 §TEXT).
        if (just !== "0") {
          w.pair(11, p.x);
          w.pair(21, p.y);
          w.pair(31, 0);
        }
        break;
      }
    }
  }

  w.pair(0, "ENDSEC");
}

export function toDxf(sheet: Sheet): string {
  const w = new Writer();
  writeHeader(w, sheet);
  writeTables(w);
  writeEntities(w, sheet.prims);
  w.pair(0, "EOF");
  return w.text();
}
