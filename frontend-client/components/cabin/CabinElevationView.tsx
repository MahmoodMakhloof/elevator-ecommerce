"use client";

import {
  fitScale,
  doorElevationRect,
  COP_WIDTH_MM,
  type CopPlacement,
  type Dimensions,
  type DoorPlacement,
} from "@/lib/cabin/geometry";

const VB = 400;
const MARGIN = 56;

interface Props {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  wallColor: string;
  ceilingColor: string;
  floorColor: string;
  doorColor: string;
  /** Drawn only when it sits on the front wall — the one this view shows. */
  cop?: CopPlacement | null;
  /** A full-height column instead of a hand-height plate. */
  copColumn?: boolean;
}

export function CabinElevationView({
  dimensions,
  doors,
  wallColor,
  ceilingColor,
  floorColor,
  doorColor,
  cop,
  copColumn = false,
}: Props) {
  const g = fitScale(dimensions.widthMm, dimensions.heightMm, VB, VB, MARGIN);
  const ceilingH = Math.min(18, g.h * 0.08);
  const floorH = Math.min(22, g.h * 0.1);

  const frontDoors = doors
    .map((d) => ({ d, r: doorElevationRect(d, dimensions) }))
    .filter((x) => x.r !== null) as { d: DoorPlacement; r: NonNullable<ReturnType<typeof doorElevationRect>> }[];

  return (
    <svg
      viewBox={`0 0 ${VB} ${VB}`}
      className="mx-auto h-auto max-h-[520px] w-full select-none"
      role="img"
      aria-label="Cabin front elevation"
    >
      {/* wall panel */}
      <rect x={g.ox} y={g.oy} width={g.w} height={g.h} fill={wallColor} className="stroke-border" strokeWidth={1.5} rx={2} />
      {/* ceiling band */}
      <rect x={g.ox} y={g.oy} width={g.w} height={ceilingH} fill={ceilingColor} className="stroke-border" strokeWidth={0.75} />
      {/* floor band (marble) */}
      <rect x={g.ox} y={g.oy + g.h - floorH} width={g.w} height={floorH} fill={floorColor} className="stroke-border" strokeWidth={0.75} />

      {/* doors on the front wall */}
      {frontDoors.map(({ d, r }) => {
        const x = g.ox + r.xMm * g.scale;
        const w = r.widthMm * g.scale;
        const h = r.heightMm * g.scale;
        const y = g.oy + g.h - floorH - h;
        return (
          <g key={d.id}>
            {/* the opening: a view into the cabin, framed in the door finish */}
            <rect x={x} y={y} width={w} height={h} className="fill-foreground/15" />
            <rect x={x} y={y + h * 0.82} width={w} height={h * 0.18} fill={floorColor} opacity={0.6} />
            <rect x={x} y={y} width={w} height={h} fill="none" stroke={doorColor} strokeWidth={4} />
            <rect x={x - 2} y={y - 2} width={w + 4} height={h + 2} fill="none" className="stroke-foreground/50" strokeWidth={1} />
          </g>
        );
      })}

      {/* control panel on the front wall */}
      {cop?.wall === "FRONT" &&
        (() => {
          const floorTop = g.oy + g.h - floorH;
          const bottomMm = copColumn ? 60 : 820;
          const topMm = copColumn ? dimensions.heightMm - 60 : 1820;
          const x = g.ox + (cop.offsetMm + COP_WIDTH_MM * 0.1) * g.scale;
          const w = COP_WIDTH_MM * 0.8 * g.scale;
          const y = Math.max(g.oy + ceilingH, floorTop - topMm * g.scale);
          const h = floorTop - bottomMm * g.scale - y;
          return (
            <g aria-label="Control panel">
              <rect x={x} y={y} width={w} height={h} rx={1.5} className="fill-foreground/70 stroke-foreground/80" strokeWidth={0.75} />
              <rect x={x + w * 0.18} y={y + 6} width={w * 0.64} height={Math.max(4, w * 0.3)} className="fill-electric" rx={1} />
            </g>
          );
        })()}

      {/* dimension labels */}
      <g className="text-muted-foreground" fill="currentColor" stroke="currentColor">
        <line x1={g.ox} y1={g.oy + g.h + 22} x2={g.ox + g.w} y2={g.oy + g.h + 22} strokeWidth={1} />
        <text x={g.ox + g.w / 2} y={g.oy + g.h + 38} textAnchor="middle" fontSize={13} stroke="none">
          {dimensions.widthMm} mm
        </text>
        <line x1={g.ox - 22} y1={g.oy} x2={g.ox - 22} y2={g.oy + g.h} strokeWidth={1} />
        <text
          x={g.ox - 36}
          y={g.oy + g.h / 2}
          textAnchor="middle"
          fontSize={13}
          stroke="none"
                   transform={`rotate(-90 ${g.ox - 36} ${g.oy + g.h / 2})`}
        >
          {dimensions.heightMm} mm
        </text>
      </g>
    </svg>
  );
}
