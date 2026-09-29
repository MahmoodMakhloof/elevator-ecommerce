"use client";

import { sheetBounds, type Layer, type Prim, type Sheet } from "@/lib/cabin/drawings";

/**
 * Renders a CAD `Sheet` (mm, y-up) as plain SVG. The prims are drawn inside a
 * y-flipped group so their coordinates stay in CAD space; each text is
 * counter-flipped so it reads upright. Colours come from theme tokens via
 * `currentColor`, so the drawing follows light/dark — the file exports
 * (PDF/DXF) use fixed black strokes instead.
 */

const LAYER_CLASS: Record<Layer, string> = {
  CABIN: "text-foreground",
  DOORS: "text-primary",
  COP: "text-electric",
  FIXTURES: "text-muted-foreground",
  DIMS: "text-muted-foreground",
  TEXT: "text-foreground",
};

/** Screen-px stroke widths (non-scaling). */
const STROKE: Record<Layer, number> = { CABIN: 1.5, DOORS: 1.5, COP: 1.25, FIXTURES: 1, DIMS: 0.75, TEXT: 1 };

const PAD_MM = 60;

interface Props {
  sheet: Sheet;
  className?: string;
  /** Door id whose prims are emphasised (thicker strokes). */
  highlightDoorId?: string | null;
}

function arcPath(p: Extract<Prim, { t: "arc" }>): string {
  const sweep = ((p.a1 - p.a0) % 360 + 360) % 360 || 360;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const pt = (deg: number) => `${p.cx + p.r * Math.cos(rad(deg))} ${p.cy + p.r * Math.sin(rad(deg))}`;
  if (sweep === 360) {
    return `M ${pt(p.a0)} A ${p.r} ${p.r} 0 1 1 ${pt(p.a0 + 180)} A ${p.r} ${p.r} 0 1 1 ${pt(p.a0)}`;
  }
  // In the (un-flipped) y-up local space, sweep-flag 1 = increasing angle = CCW.
  return `M ${pt(p.a0)} A ${p.r} ${p.r} 0 ${sweep > 180 ? 1 : 0} 1 ${pt(p.a0 + sweep)}`;
}

function renderPrim(p: Prim, key: number, highlight: boolean) {
  const common = {
    className: LAYER_CLASS[p.layer],
    stroke: "currentColor",
    strokeWidth: STROKE[p.layer] * (highlight ? 2 : 1),
    vectorEffect: "non-scaling-stroke" as const,
    fill: "none",
  };
  switch (p.t) {
    case "line":
      return (
        <line
          key={key}
          {...common}
          x1={p.x1}
          y1={p.y1}
          x2={p.x2}
          y2={p.y2}
          strokeDasharray={p.dash ? "6 4" : undefined}
          strokeLinecap="round"
        />
      );
    case "rect":
      return (
        <rect
          key={key}
          {...common}
          x={p.x}
          y={p.y}
          width={p.w}
          height={p.h}
          fill={p.fill ? "currentColor" : "none"}
          fillOpacity={p.fill ? 0.15 : undefined}
        />
      );
    case "arc":
      return <path key={key} {...common} d={arcPath(p)} />;
    case "text":
      return (
        <text
          key={key}
          className={LAYER_CLASS[p.layer]}
          fill="currentColor"
          fontSize={p.size}
          textAnchor={p.anchor ?? "start"}
          // Counter-flip so the text reads upright; CCW (y-up) becomes negative in y-down.
          transform={`translate(${p.x} ${p.y}) scale(1 -1)${p.rotate ? ` rotate(${-p.rotate})` : ""}`}
        >
          {p.text}
        </text>
      );
  }
}

export function CabinDrawing({ sheet, className, highlightDoorId }: Props) {
  const b = sheetBounds(sheet);
  const x = b.minX - PAD_MM;
  const w = b.maxX - b.minX + PAD_MM * 2;
  const h = b.maxY - b.minY + PAD_MM * 2;
  // After scale(1,-1), CAD y ∈ [minY, maxY] maps to SVG y ∈ [-maxY, -minY].
  const y = -(b.maxY + PAD_MM);
  return (
    <svg
      viewBox={`${x} ${y} ${w} ${h}`}
      className={className}
      role="img"
      aria-label={sheet.title}
      direction="ltr"
      // Dimension text is always LTR, even inside an RTL page.
      style={{ direction: "ltr", unicodeBidi: "isolate" }}
      fontFamily="inherit"
    >
      <g transform="scale(1 -1)">
        {sheet.prims.map((p, i) => renderPrim(p, i, !!highlightDoorId && p.ref === highlightDoorId))}
      </g>
    </svg>
  );
}
