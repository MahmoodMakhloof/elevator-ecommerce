"use client";

/**
 * The waiting request radiating to the area's traders (v7 motion on the real
 * T-Offers waiting state): rings from the request, trader dots lighting up.
 * Decorative (aria-hidden); the real reach count is in the title next to it
 * (`tradersNotified`, passed as ?sent= after sending) — never invented here.
 * CSS only; prefers-reduced-motion: static dots, no rings.
 */
import { Package } from "lucide-react";

const DOTS: Array<[number, number]> = [[-92, -30], [80, -36], [-60, 34], [100, 26], [-120, 6], [36, -46], [-24, -50], [126, -8], [58, 44], [-104, 46]];

export function Radiating() {
  return (
    <div aria-hidden className="relative mx-auto h-[120px] w-[280px]">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="mx-ring absolute start-1/2 top-1/2 -ms-5 -mt-5 size-10 rounded-full border-[1.5px] border-action"
          style={{ animationDelay: `${i * 800}ms` }}
        />
      ))}
      {DOTS.map(([dx, dy], i) => (
        <span
          key={i}
          className="mx-dot absolute size-2.5 rounded-full bg-action"
          style={{ top: 60 + dy - 5, insetInlineStart: 140 + dx - 5, animationDelay: `${Math.round(Math.hypot(dx, dy) * 6)}ms` }}
        />
      ))}
      <span className="absolute start-1/2 top-1/2 -ms-6 -mt-6 grid size-12 place-items-center rounded-full bg-ink text-white shadow-2">
        <Package className="size-5" strokeWidth={1.75} />
      </span>
    </div>
  );
}
