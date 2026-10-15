"use client";

import { useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import {
  cabinCarriesDoorLeaves,
  fitScale,
  doorSegmentPlan,
  pointerToOffsetMm,
  nearestWall,
  COP_WIDTH_MM,
  type CopPlacement,
  type Dimensions,
  type DoorPlacement,
  type Scale,
  type WallId,
} from "@/lib/cabin/geometry";
import { doorSymbol, type Prim } from "@/lib/cabin/drawings";
import type { ElevatorType } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { dragTarget, reanchor, type DragAnchor } from "@/lib/cabin/precision";

const VB = 400; // viewBox size
const MARGIN = 60;

interface Props {
  /** Only a HOME car carries its own door leaves; other types show the opening only. */
  elevatorType: ElevatorType;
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
  /** A view-only plan (shared preview, review summary): doors can be picked
   * out but never dragged, and nothing lands in undo history. */
  readOnly?: boolean;
  /** Extra layers in this view's px space (the studio's fixtures and keyboard
   * focus): `under` is drawn beneath the panel and doors, `over` on top. */
  under?: (g: Scale) => ReactNode;
  over?: (g: Scale) => ReactNode;
  /** With layers the plan is interactive: a labelled group instead of an image. */
  label?: string;
}

/**
 * Draw a plan prim (mm, y-up, cabin origin — see drawings.ts) in this view's
 * px space, where y points down and the cabin sits at (g.ox, g.oy).
 */
function PlanPrim({ p, g, d, className }: { p: Prim; g: Scale; d: Dimensions; className: string }) {
  const X = (x: number) => g.ox + x * g.scale;
  const Y = (y: number) => g.oy + (d.depthMm - y) * g.scale;
  if (p.t === "line") {
    return (
      <line
        x1={X(p.x1)}
        y1={Y(p.y1)}
        x2={X(p.x2)}
        y2={Y(p.y2)}
        className={className}
        strokeWidth={1.25}
        strokeLinecap="round"
        strokeDasharray={p.dash ? "3 3" : undefined}
      />
    );
  }
  if (p.t === "arc") {
    const pt = (deg: number) => {
      const r = (deg * Math.PI) / 180;
      return `${X(p.cx + p.r * Math.cos(r))} ${Y(p.cy + p.r * Math.sin(r))}`;
    };
    const sweep = ((p.a1 - p.a0) % 360 + 360) % 360 || 360;
    const r = p.r * g.scale;
    // y is flipped here, so a CCW (y-up) sweep is sweep-flag 0 on screen.
    return (
      <path
        d={`M ${pt(p.a0)} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 0 ${pt(p.a0 + sweep)}`}
        fill="none"
        className={className}
        strokeWidth={1}
        strokeDasharray="4 3"
      />
    );
  }
  return null;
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
  elevatorType,
  dimensions,
  doors,
  cop,
  addMode,
  selectedDoorId,
  onPlaceDoor,
  onMoveDoor,
  onSelectDoor,
  readOnly = false,
  under,
  over,
  label,
}: Props) {
  const { locale } = useI18n();
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  /** v2: where the drag (or its Shift = fine mode) started, so the door never jumps. */
  const anchor = useRef<DragAnchor | null>(null);
  const g = fitScale(dimensions.widthMm, dimensions.depthMm, VB, VB, MARGIN);
  const leaves = cabinCarriesDoorLeaves(elevatorType);

  const handleSurfaceClick = (evt: React.PointerEvent) => {
    if (!addMode || readOnly || !svgRef.current) return;
    const p = svgPoint(evt, svgRef.current);
    if (!p) return;
    const wall = nearestWall(p.x, p.y, g);
    const offset = pointerToOffsetMm(wall, p.x, p.y, g);
    onPlaceDoor(wall, offset);
  };

  const handleDoorDown = (evt: React.PointerEvent, door: DoorPlacement) => {
    evt.stopPropagation();
    onSelectDoor(door.id);
    if (addMode || readOnly) return;
    (evt.target as Element).setPointerCapture?.(evt.pointerId);
    // One undo step per drag: moveDoor never checkpoints on its own.
    useCabinDesignStore.getState().checkpoint();
    const p = svgRef.current && svgPoint(evt, svgRef.current);
    anchor.current = p ? { pointerMm: pointerToOffsetMm(door.wall, p.x, p.y, g), offsetMm: door.offsetMm, fine: evt.shiftKey } : null;
    setDragId(door.id);
  };

  const handleMove = (evt: React.PointerEvent) => {
    if (!dragId || !svgRef.current) return;
    const p = svgPoint(evt, svgRef.current);
    if (!p) return;
    const door = doors.find((d) => d.id === dragId);
    if (!door) return;
    const pointer = pointerToOffsetMm(door.wall, p.x, p.y, g);
    if (!anchor.current) {
      onMoveDoor(dragId, pointer - door.widthMm / 2);
      return;
    }
    // Plain drag: 10 mm steps. Shift: a fifth of the pointer's travel, to the millimetre.
    anchor.current = reanchor(anchor.current, pointer, door.offsetMm, evt.shiftKey);
    onMoveDoor(dragId, dragTarget(anchor.current, pointer, evt.shiftKey));
  };

  const endDrag = () => {
    anchor.current = null;
    setDragId(null);
  };

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VB} ${VB}`}
      className="mx-auto h-auto max-h-[520px] w-full select-none touch-none"
      onPointerDown={handleSurfaceClick}
      onPointerMove={handleMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      role={under || over ? "group" : "img"}
      aria-label={
        label ?? (locale === "ar" ? "مخطط أرضية الكابينة (منظر علوي)" : "Cabin floor plan (top view)")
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
      {/* direction: numbers + units always read "1100 mm", even on an RTL page */}
      <g className="text-muted-foreground" fill="currentColor" stroke="currentColor" direction="ltr" style={{ direction: "ltr", unicodeBidi: "isolate" }}>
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
        y={g.oy + g.h - 28}
        textAnchor="middle"
        fontSize={11}
        className="fill-muted-foreground"
        style={{ pointerEvents: "none" }}
      >
        {locale === "ar" ? "الواجهة" : "FRONT"}
      </text>

      {under?.(g)}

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
          // On a side wall the label sits beside the plate and grows away from
          // it (start/end in fixed LTR), so a wide Arabic word never runs into it.
          const side = cop.wall === "LEFT" || cop.wall === "RIGHT";
          const label = {
            x: (seg.x1 + seg.x2) / 2 + inward[0] * (side ? 12 : 20),
            y: (seg.y1 + seg.y2) / 2 + inward[1] * 16 + 4,
            anchor: cop.wall === "LEFT" ? "start" : cop.wall === "RIGHT" ? "end" : "middle",
          } as const;
          return (
            <g aria-label={locale === "ar" ? "لوحة التحكم" : "Control panel"}>
              <rect x={x} y={y} width={w} height={h} rx={1.5} className="fill-electric stroke-electric" strokeWidth={1} />
              <text
                x={label.x}
                y={label.y}
                textAnchor={label.anchor}
                direction="ltr"
                fontSize={10}
                className="fill-electric font-semibold"
                style={{ pointerEvents: "none" }}
              >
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
            style={{ cursor: readOnly ? "default" : addMode ? "copy" : dragId === door.id ? "grabbing" : "grab" }}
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
            {/* leaf symbol for the opening type — the same prims as the CAD plan.
                A landing-door car (not HOME) is an opening only: no leaves. */}
            {leaves &&
              doorSymbol(door, dimensions).map((p, i) => (
                <PlanPrim key={i} p={p} g={g} d={dimensions} className={tone} />
              ))}
            <circle
              cx={mid.x + inward[0] * 12}
              cy={mid.y + inward[1] * 12}
              r={selected ? 5 : 4}
              className={selected ? "fill-primary" : "fill-muted-foreground"}
            />
          </g>
        );
      })}
      {over?.(g)}
    </svg>
  );
}
