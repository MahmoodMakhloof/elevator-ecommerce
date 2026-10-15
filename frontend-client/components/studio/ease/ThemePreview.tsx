"use client";

import { useId } from "react";
import { appearanceOf } from "@/lib/cabin/appearance";
import type { LightTemperature } from "@/lib/cabin/layout";
import type { CabinOption } from "@/lib/cabin/types";

export interface ThemePreviewLook {
  wall: CabinOption | null;
  /** The back wall's own finish. */
  accent: CabinOption | null;
  /** A two-tone lower band, and where it stops (0..1 of the wall height). */
  lower: CabinOption | null;
  splitAt: number;
  floor: CabinOption | null;
  ceiling: CabinOption | null;
  handrail: CabinOption | null;
  mirror: boolean;
  temperature: LightTemperature;
  cove: boolean;
  /** Colours to fall back on before the catalog loads. */
  palette?: string[];
}

const W = 160;
const H = 100;
const GLOW: Record<LightTemperature, string> = { WARM: "#ffd59a", NEUTRAL: "#fff6e6", COOL: "#e3f1ff" };

const color = (o: CabinOption | null, fallback: string) => (o ? appearanceOf(o).color : fallback);
const metal = (o: CabinOption | null) => {
  if (!o) return false;
  const a = appearanceOf(o);
  return a.finish === "METAL" || a.category === "METAL";
};

/**
 * A theme as a one-point-perspective cabin (the same view as the reference
 * cards): side walls, back wall (its accent), a lower band when two-tone, the
 * floor, the ceiling, rail and mirror, and the light's colour. Flat material
 * colours with a sheen on metals — cheap enough for a strip of ten cards.
 */
export function ThemePreview({ look, className }: { look: ThemePreviewLook; className?: string }) {
  const id = useId().replace(/:/g, "");
  const p = look.palette ?? [];
  const wall = color(look.wall, p[0] ?? "#c9ced3");
  const back = look.accent ? color(look.accent, wall) : wall;
  const floor = color(look.floor, p[2] ?? "#cfcac2");
  const ceiling = color(look.ceiling, "#eceeef");
  const lower = look.lower ? color(look.lower, wall) : null;
  const rail = look.handrail ? color(look.handrail, "#c9ced3") : null;

  const bx0 = 46;
  const bx1 = 114;
  const by0 = 22;
  const by1 = 76;
  const poly = (pts: number[][]) => pts.map((q) => q.join(",")).join(" ");
  const left = poly([[0, 0], [bx0, by0], [bx0, by1], [0, H]]);
  const right = poly([[W, 0], [bx1, by0], [bx1, by1], [W, H]]);
  const top = poly([[0, 0], [W, 0], [bx1, by0], [bx0, by0]]);
  const bottom = poly([[0, H], [W, H], [bx1, by1], [bx0, by1]]);
  // The lower band, as a fraction from the floor up, on each wall.
  const k = Math.min(0.8, Math.max(0.2, look.splitAt));
  const backBand = by1 - (by1 - by0) * k;
  const sideBandAt = (edgeTop: number, edgeBottom: number) => edgeBottom - (edgeBottom - edgeTop) * k;
  const leftBand = poly([[0, sideBandAt(0, H)], [bx0, backBand], [bx0, by1], [0, H]]);
  const rightBand = poly([[W, sideBandAt(0, H)], [bx1, backBand], [bx1, by1], [W, H]]);
  const sheen = (o: CabinOption | null) => (metal(o) ? `url(#${id}-sheen)` : "transparent");
  const railY = by0 + (by1 - by0) * 0.58;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.7" stopColor="#000" stopOpacity="0.12" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id={`${id}-l`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.3" />
          <stop offset="1" stopColor="#000" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id={`${id}-r`} x1="1" x2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.3" />
          <stop offset="1" stopColor="#000" stopOpacity="0.06" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0" r="0.95">
          <stop offset="0" stopColor={GLOW[look.temperature]} stopOpacity="0.55" />
          <stop offset="1" stopColor={GLOW[look.temperature]} stopOpacity="0" />
        </radialGradient>
      </defs>
      <polygon points={top} fill={ceiling} />
      <polygon points={top} fill={sheen(look.ceiling)} />
      <polygon points={bottom} fill={floor} />
      <polygon points={left} fill={wall} />
      <polygon points={left} fill={sheen(look.wall)} />
      <polygon points={right} fill={wall} />
      <polygon points={right} fill={sheen(look.wall)} />
      <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} fill={back} />
      <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} fill={sheen(look.accent ?? look.wall)} />
      {lower && (
        <g>
          <polygon points={leftBand} fill={lower} />
          <polygon points={rightBand} fill={lower} />
          <rect x={bx0} y={backBand} width={bx1 - bx0} height={by1 - backBand} fill={lower} />
          <polygon points={leftBand} fill={sheen(look.lower)} />
          <polygon points={rightBand} fill={sheen(look.lower)} />
        </g>
      )}
      <polygon points={left} fill={`url(#${id}-l)`} />
      <polygon points={right} fill={`url(#${id}-r)`} />
      {look.mirror && (
        <rect
          x={bx0 + (bx1 - bx0) * 0.2}
          y={by0 + (by1 - by0) * 0.1}
          width={(bx1 - bx0) * 0.6}
          height={(by1 - by0) * 0.4}
          fill="#e3eaee"
          opacity={0.9}
          stroke="#9aa3aa"
          strokeWidth={0.4}
        />
      )}
      {rail && (
        <g stroke={rail} strokeLinecap="round">
          <line x1={bx0 + 3} x2={bx1 - 3} y1={railY} y2={railY} strokeWidth={1.3} />
          <line x1={3} y1={railY + (H - railY) * 0.24} x2={bx0 - 1} y2={railY + 0.4} strokeWidth={1.7} />
          <line x1={W - 3} y1={railY + (H - railY) * 0.24} x2={bx1 + 1} y2={railY + 0.4} strokeWidth={1.7} />
        </g>
      )}
      {look.cove && (
        <polyline points={poly([[2, 1.5], [bx0, by0 + 0.8], [bx1, by0 + 0.8], [W - 2, 1.5]])} fill="none" stroke={GLOW[look.temperature]} strokeWidth={1.6} strokeOpacity={0.95} />
      )}
      <rect width={W} height={H} fill={`url(#${id}-glow)`} />
      <g stroke="#000" strokeOpacity="0.16" strokeWidth="0.4" fill="none">
        <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} />
        <line x1={0} y1={0} x2={bx0} y2={by0} />
        <line x1={W} y1={0} x2={bx1} y2={by0} />
        <line x1={0} y1={H} x2={bx0} y2={by1} />
        <line x1={W} y1={H} x2={bx1} y2={by1} />
      </g>
    </svg>
  );
}
