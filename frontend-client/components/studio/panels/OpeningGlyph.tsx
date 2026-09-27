import type { DoorOpening } from "@/lib/cabin/types";
import { cn } from "@/lib/utils";

/**
 * A small front-elevation pictogram of how a door opens: the frame, its leaves
 * and arrows for the travel. Drawn in currentColor so it follows the theme.
 * Always LTR: it is a drawing, not text.
 */
export function OpeningGlyph({ opening, className }: { opening: DoorOpening; className?: string }) {
  const leaf = "fill-current opacity-15";
  const line = { stroke: "currentColor", strokeWidth: 1.5, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const arrow = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = Math.sign(x2 - x1);
    const dy = Math.sign(y2 - y1);
    const head = dx
      ? `M${x2 - dx * 3} ${y2 - 3} L${x2} ${y2} L${x2 - dx * 3} ${y2 + 3}`
      : `M${x2 - 3} ${y2 - dy * 3} L${x2} ${y2} L${x2 + 3} ${y2 - dy * 3}`;
    return <path {...line} className="text-electric" d={`M${x1} ${y1} L${x2} ${y2} ${head}`} />;
  };

  let body: React.ReactNode;
  switch (opening) {
    case "CENTER":
      body = (
        <>
          <rect x="10" y="6" width="14" height="30" className={leaf} />
          <rect x="24" y="6" width="14" height="30" className={leaf} />
          <path {...line} d="M24 6 V36" />
          {arrow(21, 21, 13, 21)}
          {arrow(27, 21, 35, 21)}
        </>
      );
      break;
    case "SIDE_2":
      body = (
        <>
          <rect x="10" y="6" width="14" height="30" className={leaf} />
          <rect x="24" y="6" width="14" height="30" className={cn(leaf, "opacity-25")} />
          <path {...line} d="M24 6 V36" />
          {arrow(33, 21, 15, 21)}
        </>
      );
      break;
    case "SIDE_3":
      body = (
        <>
          <rect x="10" y="6" width="9.33" height="30" className={leaf} />
          <rect x="19.33" y="6" width="9.33" height="30" className={cn(leaf, "opacity-20")} />
          <rect x="28.66" y="6" width="9.34" height="30" className={cn(leaf, "opacity-25")} />
          <path {...line} d="M19.33 6 V36 M28.66 6 V36" />
          {arrow(34, 21, 14, 21)}
        </>
      );
      break;
    case "VERTICAL_BIPARTING":
      body = (
        <>
          <rect x="10" y="6" width="28" height="15" className={leaf} />
          <rect x="10" y="21" width="28" height="15" className={leaf} />
          <path {...line} d="M10 21 H38" />
          {arrow(24, 17, 24, 9)}
          {arrow(24, 25, 24, 33)}
        </>
      );
      break;
    case "SWING":
      body = (
        <>
          <rect x="10" y="6" width="28" height="30" className={leaf} />
          <circle cx="33" cy="22" r="1.6" className="fill-current" />
          <path {...line} className="text-electric" strokeDasharray="2.5 2" d="M10 6 L20 12 V30 L10 36" />
        </>
      );
      break;
  }

  return (
    <svg viewBox="0 0 48 40" aria-hidden className={cn("shrink-0", className)} style={{ direction: "ltr" }}>
      <path {...line} d="M8 37 V4 H40 V37" />
      <path {...line} d="M4 37 H44" />
      {body}
    </svg>
  );
}
