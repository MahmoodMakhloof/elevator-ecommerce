import { BARS, DISPLAY_BOX, FLASHING_DIGIT, type BarId } from "{{READER}}";
import { cn } from "@/lib/utils";

/**
 * A seven-segment display as the controller shows it: lit bars in amber on the navy panel.
 * With `onToggle` every bar is a switch with a finger-sized area; without it, one picture.
 */
export function SegmentDisplay({
  lit,
  flashing = false,
  label,
  onToggle,
  barName,
  className,
}: {
  /** Lit bars, e.g. "ABF". */
  lit: string;
  /** The floor number that appears and disappears, instead of a fixed shape. */
  flashing?: boolean;
  label: string;
  onToggle?: (bar: BarId) => void;
  /** Name of a bar for screen readers (with onToggle). */
  barName?: (bar: (typeof BARS)[number]) => string;
  className?: string;
}) {
  const bars = flashing ? FLASHING_DIGIT : lit;
  const { width, height, touchX, touchY } = DISPLAY_BOX;
  const [padX, padY] = onToggle ? [touchX, touchY] : [2, 2];
  return (
    <svg
      viewBox={`${-padX} ${-padY} ${width + 2 * padX} ${height + 2 * padY}`}
      role={onToggle ? "group" : "img"}
      aria-label={label}
      className={cn("block shrink-0", flashing && "motion-safe:animate-pulse", className)}
    >
      {BARS.map((b) => {
        const on = bars.includes(b.id);
        const [x, y, w, h] = b.bar;
        const bar = <rect x={x} y={y} width={w} height={h} rx={5} className={cn("transition-colors duration-100", on ? "fill-signal" : "fill-ink-3")} />;
        if (!onToggle) return <g key={b.id}>{bar}</g>;
        const [tx, ty, tw, th] = b.touch;
        return (
          <g
            key={b.id}
            role="switch"
            aria-checked={on}
            aria-label={barName?.(b)}
            tabIndex={0}
            onClick={() => onToggle(b.id)}
            onKeyDown={(e) => {
              if (e.key !== " " && e.key !== "Enter") return;
              e.preventDefault();
              onToggle(b.id);
            }}
            className="group cursor-pointer touch-manipulation outline-none!"
          >
            {bar}
            <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={8} className="fill-none stroke-transparent stroke-2 group-focus-visible:stroke-ink-foreground" />
            <rect x={tx} y={ty} width={tw} height={th} className="fill-transparent" />
          </g>
        );
      })}
    </svg>
  );
}

/** The display as a small tile next to a code. */
export function SegmentTile({ lit, flashing, label, className }: { lit: string; flashing?: boolean; label: string; className?: string }) {
  return (
    <span className={cn("grid h-16 w-12 shrink-0 place-items-center rounded-md bg-ink", className)}>
      <SegmentDisplay lit={lit} flashing={flashing} label={label} className="h-12 w-auto" />
    </span>
  );
}
