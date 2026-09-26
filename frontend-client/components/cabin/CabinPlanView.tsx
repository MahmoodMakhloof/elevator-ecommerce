"use client";

import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  fitScale,
  doorSegmentPlan,
  pointerToOffsetMm,
  nearestWall,
  COP_WIDTH_MM,
  type CopPlacement,
  type Dimensions,
  type DoorPlacement,
  type WallId,
} from "@/lib/cabin/geometry";

const VB = 400; // viewBox size
const MARGIN = 60;

interface Props {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  /** The control panel, drawn as a plate on the inside face of its wall. */
  cop?: CopPlacement | null;
  /** Kept for callers; openings are drawn in neutral wall tones. */
  wallColor?: string;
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
  cop,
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
      className="mx-auto h-auto max-h-[520px] w-full select-none touch-none"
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

      {/* control panel — a plate on the inside of its wall */}
      {cop &&
        (() => {
          const seg = doorSegmentPlan(
            { id: "cop", wall: cop.wall, offsetMm: cop.offsetMm, widthMm: COP_WIDTH_MM },
            dimensions,
            g,
          );
          const inward = { FRONT: [0, -1], BACK: [0, 1], LEFT: [1, 0], RIGHT: [-1, 0] }[cop.wall];
          const depth = 7;
          const x = Math.min(seg.x1, seg.x2, seg.x1 + inward[0] * depth);
          const y = Math.min(seg.y1, seg.y2, seg.y1 + inward[1] * depth);
          const w = Math.abs(seg.x2 - seg.x1) || depth;
          const h = Math.abs(seg.y2 - seg.y1) || depth;
          const label = {
            x: (seg.x1 + seg.x2) / 2 + inward[0] * 20,
            y: (seg.y1 + seg.y2) / 2 + inward[1] * 20 + 4,
          };
          return (
            <g aria-label={locale === "ar" ? "لوحة التحكم" : "Control panel"}>
              <rect x={x} y={y} width={w} height={h} rx={1.5} className="fill-electric stroke-electric" strokeWidth={1} />
              <text x={label.x} y={label.y} textAnchor="middle" fontSize={10} className="fill-electric font-semibold">
                {locale === "ar" ? "اللوحة" : "COP"}
              </text>
            </g>
          );
        })()}

      {/* doors — drawn as openings cut into the wall, not as solid bars */}
      {doors.map((door) => {
        const seg = doorSegmentPlan(door, dimensions, g);
        const mid = { x: (seg.x1 + seg.x2) / 2, y: (seg.y1 + seg.y2) / 2 };
        const selected = door.id === selectedDoorId;
        // Unit vector pointing into the cabin, for jambs and the parked leaves.
        const inward = {
          FRONT: [0, -1],
          BACK: [0, 1],
          LEFT: [1, 0],
          RIGHT: [-1, 0],
        }[door.wall];
        const jamb = 7;
        const tone = selected ? "stroke-primary" : "stroke-foreground/70";
        return (
          <g
            key={door.id}
            style={{ cursor: addMode ? "copy" : dragId === door.id ? "grabbing" : "grab" }}
            onPointerDown={(e) => handleDoorDown(e, door)}
          >
            {/* generous invisible hit area for touch */}
            <line x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2} stroke="transparent" strokeWidth={22} />
            {/* the gap in the wall */}
            <line x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2} className="stroke-card" strokeWidth={5} />
            {selected && (
              <line
                x1={seg.x1}
                y1={seg.y1}
                x2={seg.x2}
                y2={seg.y2}
                className="stroke-primary/25"
                strokeWidth={12}
                strokeLinecap="round"
              />
            )}
            {/* jambs */}
            {[
              [seg.x1, seg.y1],
              [seg.x2, seg.y2],
            ].map(([x, y], i) => (
              <line
                key={i}
                x1={x - inward[0] * 3}
                y1={y - inward[1] * 3}
                x2={x + inward[0] * jamb}
                y2={y + inward[1] * jamb}
                className={tone}
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            ))}
            {/* sliding leaves, parked open */}
            <line
              x1={seg.x1 + inward[0] * 4}
              y1={seg.y1 + inward[1] * 4}
              x2={seg.x2 + inward[0] * 4}
              y2={seg.y2 + inward[1] * 4}
              className={tone}
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            <circle
              cx={mid.x + inward[0] * 12}
              cy={mid.y + inward[1] * 12}
              r={selected ? 5 : 4}
              className={selected ? "fill-primary" : "fill-muted-foreground"}
            />
          </g>
        );
      })}
    </svg>
  );
}
