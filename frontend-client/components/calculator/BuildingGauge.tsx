"use client";

import { MAX_FLOORS } from "@/lib/calculator/estimate";

const SHOWN = 12;

/**
 * The real building the user is describing: one slab per floor (up to 12 drawn;
 * a taller building keeps the full height and says so), the car on the top stop.
 * It grows/shrinks with the floors input (CSS transitions, transform/opacity
 * only; reduced motion is handled globally). No fake data: `floors` is the
 * calculator's own safe value.
 */
export function BuildingGauge({ floors }: { floors: number }) {
  const drawn = Math.min(SHOWN, Math.max(1, floors));
  return (
    <div
      className="flex items-end gap-2"
      role="img"
      aria-label={`مبنى من ${floors} أدوار فوق الأرضي`}
    >
      <div className="relative flex h-[132px] w-16 flex-col-reverse justify-start gap-0.5 overflow-hidden rounded-md border border-ink-foreground/15 bg-ink-foreground/5 p-1">
        {Array.from({ length: SHOWN }, (_, i) => (
          <i
            key={i}
            className="block h-[8px] shrink-0 origin-bottom rounded-sm bg-ink-foreground/25 transition-[opacity,transform] duration-300 motion-reduce:transition-none"
            style={{
              opacity: i < drawn ? 1 : 0,
              transform: i < drawn ? "scaleY(1)" : "scaleY(0.2)",
              transitionDelay: `${i < drawn ? Math.min(i, 12) * 18 : 0}ms`,
            }}
          />
        ))}
        <i
          className="absolute start-1/2 size-3 -translate-x-1/2 rounded-sm bg-electric transition-[bottom] duration-500 ease-out motion-reduce:transition-none"
          style={{ bottom: `${4 + (drawn - 1) * 10}px` }}
        />
      </div>
      <span className="pb-1 text-xs tabular-nums text-ink-foreground/70">
        {floors > SHOWN ? `${floors}+` : floors}
        <span className="block">{floors >= MAX_FLOORS ? "الحد الأقصى" : "أدوار"}</span>
      </span>
    </div>
  );
}
