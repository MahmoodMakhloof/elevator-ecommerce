"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Thumb-reach primary actions on phones; hidden from md up (pages show inline actions there).
 *
 * While mounted it publishes its rendered height as `--sticky-bar-h` on <html>
 * so the floating WhatsApp / chat launchers can sit above it. From md up the
 * bar is `display: none`, its measured height is 0, and the launchers also
 * switch to fixed md: offsets. The variable is removed on unmount.
 *
 * It renders no inline spacer: the `data-sticky-action-bar` flag lets
 * globals.css pad the bottom of the page (the site footer) on phones, so the
 * footer's last row clears the bar wherever the bar is placed in the tree.
 */
export function StickyActionBar({ children, className }: { children: React.ReactNode; className?: string }) {
  const barRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const root = document.documentElement;
    const publish = () =>
      root.style.setProperty("--sticky-bar-h", `${Math.round(bar.getBoundingClientRect().height)}px`);
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(bar);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--sticky-bar-h");
    };
  }, []);

  return (
    <div
      ref={barRef}
      data-sticky-action-bar=""
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:hidden",
        className,
      )}
    >
      <div className="flex gap-2 [&>*]:flex-1">{children}</div>
    </div>
  );
}
