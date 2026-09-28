"use client";

import { useId } from "react";
import { appearanceOf, type Appearance } from "@/lib/cabin/appearance";
import { ceilingPatternSvg } from "@/lib/cabin/ceiling-patterns";
import { useProceduralSwatch } from "@/lib/cabin/materials-gen/browser";
import type { CabinOption } from "@/lib/cabin/types";

export interface CabinIllustrationProps {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  wall?: CabinOption | null;
  floor?: CabinOption | null;
  ceiling?: CabinOption | null;
  handrail?: CabinOption | null;
  mirror?: CabinOption | null;
  className?: string;
}

const W = 160;
const H = 100;

/** The surface's texture: an uploaded photo, else its generated material once ready. */
function useSurface(option: CabinOption | null | undefined): { look: Appearance | null; url: string | null } {
  const look = option ? appearanceOf(option) : null;
  const generated = useProceduralSwatch(option && !option.image && !look?.texture ? look?.procedural : undefined, 128);
  const url = option?.image || look?.texture || generated;
  return { look, url: url ?? null };
}

/**
 * A reference design drawn the way cabin catalogues photograph them: standing
 * at the door, looking at the back wall, with both side walls, the ceiling and
 * the floor in one-point perspective. Every surface uses the finish's own
 * material (photo or generated), a perforated ceiling shows its pattern lit,
 * and the handrail and mirror appear when the design has them. Pure SVG: cheap
 * enough for a grid of cards, no WebGL.
 */
export function CabinIllustration({ widthMm, depthMm, heightMm, wall, floor, ceiling, handrail, mirror, className }: CabinIllustrationProps) {
  const id = useId().replace(/:/g, "");
  const walls = useSurface(wall);
  const floors = useSurface(floor);
  const ceilings = useSurface(ceiling);

  // The back wall shrinks with depth. A car is taller than wide but the card is
  // wide, so the view is drawn as through a wide-angle lens: the back wall's
  // width is stretched (about 2×) so it reads as a room, not a corridor, while
  // wider cars still come out wider.
  const depthK = Math.min(1, Math.max(0.6, 1 - (depthMm - 1400) / 3500));
  const aspect = widthMm / Math.max(1, heightMm);
  const bh = H * 0.58 * depthK;
  const bw = Math.min(W * 0.66 * depthK, bh * aspect * 2.1);
  const bx = (W - bw) / 2;
  const by = (H - bh) / 2 - 2;
  const back = { x0: bx, y0: by, x1: bx + bw, y1: by + bh };
  const poly = (pts: number[][]) => pts.map((p) => p.join(",")).join(" ");
  const left = poly([[0, 0], [back.x0, back.y0], [back.x0, back.y1], [0, H]]);
  const right = poly([[W, 0], [back.x1, back.y0], [back.x1, back.y1], [W, H]]);
  const top = poly([[0, 0], [W, 0], [back.x1, back.y0], [back.x0, back.y0]]);
  const bottom = poly([[0, H], [W, H], [back.x1, back.y1], [back.x0, back.y1]]);

  const fill = (s: { look: Appearance | null; url: string | null }, key: string, fallback: string) =>
    s.url ? `url(#${id}-${key})` : (s.look?.color ?? fallback);
  const pattern = (s: { url: string | null }, key: string, size: number) =>
    s.url ? (
      <pattern id={`${id}-${key}`} patternUnits="userSpaceOnUse" width={size} height={size}>
        <image href={s.url} width={size} height={size} preserveAspectRatio="xMidYMid slice" />
      </pattern>
    ) : null;

  const perforation = ceilings.look?.ceilingPattern;
  const ceilingColor = ceilings.look?.color ?? "#e9ebec";
  const lit = perforation
    ? `data:image/svg+xml;utf8,${encodeURIComponent(
        ceilingPatternSvg(perforation.id, { panel: ceilingColor, hole: perforation.lit ? "#fff4d6" : "#1d2024", size: 96 }),
      )}`
    : null;

  const railY = back.y0 + (back.y1 - back.y0) * 0.6;
  const railColor = handrail ? appearanceOf(handrail).color : null;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-hidden preserveAspectRatio="xMidYMid slice">
      <defs>
        {pattern(walls, "wall", 34)}
        {pattern(floors, "floor", 30)}
        {pattern(ceilings, "ceiling", 40)}
        {lit && (
          <pattern id={`${id}-perf`} patternUnits="userSpaceOnUse" width={22} height={22}>
            <image href={lit} width={22} height={22} />
          </pattern>
        )}
        <linearGradient id={`${id}-shade-l`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="1" stopColor="#000" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id={`${id}-shade-r`} x1="1" x2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="1" stopColor="#000" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id={`${id}-shade-f`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.22" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0" r="0.9">
          <stop offset="0" stopColor="#fff8e8" stopOpacity="0.5" />
          <stop offset="1" stopColor="#fff8e8" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ceiling, floor, side walls, back wall */}
      <polygon points={top} fill={perforation ? ceilingColor : fill(ceilings, "ceiling", "#e9ebec")} />
      {lit && <polygon points={top} fill={`url(#${id}-perf)`} />}
      <polygon points={bottom} fill={fill(floors, "floor", "#cfcac2")} />
      <polygon points={bottom} fill={`url(#${id}-shade-f)`} />
      <polygon points={left} fill={fill(walls, "wall", "#c9ced3")} />
      <polygon points={left} fill={`url(#${id}-shade-l)`} />
      <polygon points={right} fill={fill(walls, "wall", "#c9ced3")} />
      <polygon points={right} fill={`url(#${id}-shade-r)`} />
      <rect x={back.x0} y={back.y0} width={back.x1 - back.x0} height={back.y1 - back.y0} fill={fill(walls, "wall", "#c9ced3")} />

      {mirror && (
        <rect
          x={back.x0 + (back.x1 - back.x0) * 0.18}
          y={back.y0 + (back.y1 - back.y0) * 0.1}
          width={(back.x1 - back.x0) * 0.64}
          height={(back.y1 - back.y0) * 0.42}
          fill="#dfe6ea"
          opacity={0.85}
          stroke="#aab2b8"
          strokeWidth={0.4}
        />
      )}
      {railColor && (
        <>
          <line x1={back.x0 + 3} x2={back.x1 - 3} y1={railY} y2={railY} stroke={railColor} strokeWidth={1.3} strokeLinecap="round" />
          <line x1={2} y1={railY + (H - railY) * 0.22} x2={back.x0 - 1} y2={railY + 0.4} stroke={railColor} strokeWidth={1.6} strokeLinecap="round" />
          <line x1={W - 2} y1={railY + (H - railY) * 0.22} x2={back.x1 + 1} y2={railY + 0.4} stroke={railColor} strokeWidth={1.6} strokeLinecap="round" />
        </>
      )}

      {/* the light falling from the ceiling, and the corner lines */}
      <rect width={W} height={H} fill={`url(#${id}-glow)`} />
      <g stroke="#000" strokeOpacity="0.18" strokeWidth="0.4" fill="none">
        <rect x={back.x0} y={back.y0} width={back.x1 - back.x0} height={back.y1 - back.y0} />
        <line x1={0} y1={0} x2={back.x0} y2={back.y0} />
        <line x1={W} y1={0} x2={back.x1} y2={back.y0} />
        <line x1={0} y1={H} x2={back.x0} y2={back.y1} />
        <line x1={W} y1={H} x2={back.x1} y2={back.y1} />
      </g>
    </svg>
  );
}
