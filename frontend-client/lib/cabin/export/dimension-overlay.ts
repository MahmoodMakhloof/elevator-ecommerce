/**
 * Dimension lines drawn over a 3D snapshot: width, depth and height of the car
 * as architects mark them, a thin line with end ticks and the size in mm on a
 * white label. The 3D view projects the car's edges to pixels; this only draws.
 */

export type Px = [number, number];

export interface DimensionLine {
  a: Px;
  b: Px;
  label: string;
}

const INK = "#1f2a3d";

/** `unit` scales strokes and type (1 = 22 px labels). */
export function drawDimensionLines(ctx: CanvasRenderingContext2D, lines: DimensionLine[], unit: number, fontFamily: string) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 2 * unit;
  ctx.lineCap = "round";
  ctx.font = `600 ${Math.round(22 * unit)}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const { a, b, label } of lines) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 40 * unit) continue; // too foreshortened to read
    const [nx, ny] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    const tick = 9 * unit;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    for (const p of [a, b]) {
      ctx.moveTo(p[0] - nx * tick, p[1] - ny * tick);
      ctx.lineTo(p[0] + nx * tick, p[1] + ny * tick);
    }
    ctx.stroke();

    const [cx, cy] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const w = ctx.measureText(label).width + 16 * unit;
    const h = 32 * unit;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 6 * unit);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(label, cx, cy + unit);
  }
  ctx.restore();
}

/** "1100 mm" with Latin digits in both languages, as on the drawings. */
export const mmLabel = (mm: number) => `${Math.round(mm)} mm`;
