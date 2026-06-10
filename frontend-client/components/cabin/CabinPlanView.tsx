"use client";

import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  fitScale,
  doorSegmentPlan,
  pointerToOffsetMm,
  nearestWall,
  wallLengthMm,
  type Dimensions,
  type DoorPlacement,
  type WallId,
} from "@/lib/cabin/geometry";

const VB = 400; // viewBox size
const MARGIN = 60;

interface Props {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  wallColor: string;
  addMode: boolean;
  selectedDoorId: string | null;
  onPlaceDoor: (wall: WallId, offsetMm: number) => void;
  onMoveDoor: (id: string, offsetMm: number) => void;
  onSelectDoor: (id: string | null) => void;
}

function svgPoint(evt: React.PointerEvent, svg: SVGSVGElement) {
  const pt = svg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  return pt.matrixTransform(ctm.inverse());
}

export function CabinPlanView({
  dimensions,
  doors,
  wallColor,
  addMode,
  selectedDoorId,
  onPlaceDoor,
  onMoveDoor,
  onSelectDoor,
}: Props) {
  const { locale } = useI18n();
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const g = fitScale(dimensions.widthMm, dimensions.depthMm, VB, VB, MARGIN);

  const handleSurfaceClick = (evt: React.PointerEvent) => {
    if (!addMode || !svgRef.current) return;
    const p = svgPoint(evt, svgRef.current);
    if (!p) return;
    const wall = nearestWall(p.x, p.y, g);
    const offset = pointerToOffsetMm(wall, p.x, p.y, g);
    onPlaceDoor(wall, offset);
  };

  const handleDoorDown = (evt: React.PointerEvent, door: DoorPlacement) => {
    evt.stopPropagation();
    onSelectDoor(door.id);
    if (addMode) return;
    (evt.target as Element).setPointerCapture?.(evt.pointerId);
    setDragId(door.id);
  };

  const handleMove = (evt: React.PointerEvent) => {
    if (!dragId || !svgRef.current) return;
    const p = svgPoint(evt, svgRef.current);
    if (!p) return;
    const door = doors.find((d) => d.id === dragId);
    if (!door) return;
    const raw = pointerToOffsetMm(door.wall, p.x, p.y, g) - door.widthMm / 2;
    onMoveDoor(dragId, raw);
  };

  const endDrag = () => setDragId(null);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VB} ${VB}`}
      className="w-full h-auto select-none touch-none"
      onPointerDown={handleSurfaceClick}
      onPointerMove={handleMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      role="img"
      aria-label={
        locale === "ar" ? "مخطط أرضية الكابينة (منظر علوي)" : "Cabin floor plan (top view)"
      }
    >
      {/* floor footprint */}
      <rect
        x={g.ox}
        y={g.oy}
        width={g.w}
        height={g.h}
        className="fill-muted/40 stroke-border"
        strokeWidth={1.5}
        rx={2}
      />
      {/* wall edges */}
      <rect
        x={g.ox}
        y={g.oy}
        width={g.w}
        height={g.h}
        fill="none"
        className="stroke-foreground/70"
        strokeWidth={3}
        rx={2}
        style={{ cursor: addMode ? "copy" : "default" }}
      />

      {/* dimension lines */}
      <g className="text-muted-foreground" fill="currentColor" stroke="currentColor">
        {/* width (bottom) */}
        <line x1={g.ox} y1={g.oy + g.h + 24} x2={g.ox + g.w} y2={g.oy + g.h + 24} strokeWidth={1} />
        <line x1={g.ox} y1={g.oy + g.h + 19} x2={g.ox} y2={g.oy + g.h + 29} strokeWidth={1} />
        <line x1={g.ox + g.w} y1={g.oy + g.h + 19} x2={g.ox + g.w} y2={g.oy + g.h + 29} strokeWidth={1} />
        <text
          x={g.ox + g.w / 2}
          y={g.oy + g.h + 40}
          textAnchor="middle"
          fontSize={13}
          stroke="none"
                 >
          {dimensions.widthMm} mm
        </text>
        {/* depth (right) */}
        <line x1={g.ox + g.w + 24} y1={g.oy} x2={g.ox + g.w + 24} y2={g.oy + g.h} strokeWidth={1} />
        <line x1={g.ox + g.w + 19} y1={g.oy} x2={g.ox + g.w + 29} y2={g.oy} strokeWidth={1} />
        <line x1={g.ox + g.w + 19} y1={g.oy + g.h} x2={g.ox + g.w + 29} y2={g.oy + g.h} strokeWidth={1} />
        <text
          x={g.ox + g.w + 38}
          y={g.oy + g.h / 2}
          textAnchor="middle"
          fontSize={13}
          stroke="none"
                   transform={`rotate(90 ${g.ox + g.w + 38} ${g.oy + g.h / 2})`}
        >
          {dimensions.depthMm} mm
        </text>
      </g>

      {/* FRONT label */}
      <text
        x={g.ox + g.w / 2}
        y={g.oy + g.h - 8}
        textAnchor="middle"
        fontSize={11}
        className="fill-muted-foreground"
      >
        {locale === "ar" ? "الواجهة" : "FRONT"}
      </text>

      {/* doors */}
      {doors.map((door) => {
        const seg = doorSegmentPlan(door, dimensions, g);
        const mid = { x: (seg.x1 + seg.x2) / 2, y: (seg.y1 + seg.y2) / 2 };
        const selected = door.id === selectedDoorId;
        return (
          <g key={door.id}>
            <line
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke={wallColor}
              strokeWidth={selected ? 9 : 7}
              strokeLinecap="round"
              style={{ cursor: addMode ? "copy" : "grab" }}
              onPointerDown={(e) => handleDoorDown(e, door)}
            />
            {/* swing arc hint */}
            <circle cx={mid.x} cy={mid.y} r={5} fill={selected ? "hsl(var(--primary))" : wallColor} />
          </g>
        );
      })}
    </svg>
  );
}
