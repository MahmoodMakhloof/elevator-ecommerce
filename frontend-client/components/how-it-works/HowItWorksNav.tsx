"use client";

import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface JourneyAnchor {
  id: string;
  icon: LucideIcon;
  label: string;
}

/**
 * scroll-margin for every anchored section. The chip bar (44px chips + 8px
 * padding top/bottom + hairline ≈ 3.8rem) sits under the sticky site header
 * (`--header-h`). Sections carry their own top padding (Section: py-14 /
 * md:py-24), so the margin only needs to push the section top just below the
 * header: the padding then clears the chip bar and the eyebrow lands ~10px
 * (phones) / ~30px+ (md up) under it.
 */
export const ANCHOR_SCROLL_MARGIN = "scroll-mt-[calc(var(--header-h)+1rem)] md:scroll-mt-[var(--header-h)]";

/**
 * Sticky in-page chip bar for /how-it-works. Sits right under the sticky
 * site header, scrolls sideways with snap on phones, and marks the section
 * currently in view (aria-current) so readers always know where they are.
 */
export function HowItWorksNav({ anchors, label }: { anchors: JourneyAnchor[]; label: string }) {
  const [active, setActive] = React.useState<string | null>(null);
  const navRef = React.useRef<HTMLElement>(null);

  // Scroll-spy: the active section is the last one whose top has passed a
  // line 30% down the viewport (below the sticky header + chip bar). Sections
  // between anchors (benefits, FAQ) keep the previous anchor highlighted.
  React.useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.3;
      let current: string | null = null;
      for (const a of anchors) {
        const el = document.getElementById(a.id);
        if (el && el.getBoundingClientRect().top <= line) current = a.id;
      }
      setActive(current ?? anchors[0]?.id ?? null);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [anchors]);

  // Keep the active chip visible inside the bar without moving the page.
  React.useEffect(() => {
    const nav = navRef.current;
    if (!nav || !active) return;
    const chip = nav.querySelector<HTMLElement>(`[data-anchor="${active}"]`);
    if (!chip) return;
    const navBox = nav.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();
    if (chipBox.left < navBox.left) nav.scrollBy({ left: chipBox.left - navBox.left - 16, behavior: "smooth" });
    else if (chipBox.right > navBox.right) nav.scrollBy({ left: chipBox.right - navBox.right + 16, behavior: "smooth" });
  }, [active]);

  return (
    <div className="sticky top-[var(--header-h)] z-30 border-b border-border bg-background">
      <nav
        ref={navRef}
        aria-label={label}
        className="container scrollbar-hide flex snap-x snap-mandatory items-center gap-2 overflow-x-auto scroll-px-4 px-4 py-2 sm:px-6 lg:px-8"
      >
        {anchors.map((a) => {
          const Icon = a.icon;
          const isActive = active === a.id;
          return (
            <a
              key={a.id}
              href={`#${a.id}`}
              data-anchor={a.id}
              aria-current={isActive ? "location" : undefined}
              className={cn(
                "inline-flex h-11 shrink-0 snap-start items-center gap-2 rounded-full border px-4 text-small font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "border-transparent bg-accent text-accent-foreground"
                  : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="size-4" aria-hidden />
              {a.label}
            </a>
          );
        })}
      </nav>
    </div>
  );
}
