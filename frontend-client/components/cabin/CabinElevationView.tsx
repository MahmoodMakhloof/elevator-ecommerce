"use client";

import { fitScale, doorElevationRect, type Dimensions, type DoorPlacement } from "@/lib/cabin/geometry";

const VB = 400;
const MARGIN = 56;

interface Props {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  wallColor: string;
  ceilingColor: string;
  floorColor: string;
  doorColor: string;
}

export function CabinElevationView({
  dimensions,
  doors,
  wallColor,
  ceilingColor,
  floorColor,
  doorColor,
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
