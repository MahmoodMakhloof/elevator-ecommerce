"use client";

import * as React from "react";

/**
 * For a horizontally scrolling tab row: scrolls the selected tab into view
 * (on mount and whenever the selection changes) and returns a mask style that
 * fades only the edge(s) that still hide tabs. Direction (RTL/LTR) aware.
 *
 * `activeSelector` must match the selected tab element inside the row.
 */
export function useScrollFade<T extends HTMLElement>(activeSelector: string) {
  const [el, setEl] = React.useState<T | null>(null);
  const [fade, setFade] = React.useState({ left: false, right: false });

  React.useEffect(() => {
    if (!el) return;
    const update = () => {
      // scrollLeft runs 0..max in LTR and -max..0 in RTL.
      const max = el.scrollWidth - el.clientWidth;
      const rtl = getComputedStyle(el).direction === "rtl";
      const lo = rtl ? -max : 0;
      const hi = rtl ? 0 : max;
      const left = max > 1 && el.scrollLeft > lo + 1;
      const right = max > 1 && el.scrollLeft < hi - 1;
      setFade((f) => (f.left === left && f.right === right ? f : { left, right }));
    };
    const reveal = () => {
      const active = el.querySelector<HTMLElement>(activeSelector);
      if (!active) return;
      const box = el.getBoundingClientRect();
      const tab = active.getBoundingClientRect();
      if (tab.left < box.left) el.scrollBy({ left: -(box.left - tab.left + 8) });
      else if (tab.right > box.right) el.scrollBy({ left: tab.right - box.right + 8 });
    };
    reveal();
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const mo = new MutationObserver(() => {
      reveal();
      update();
    });
    mo.observe(el, { attributes: true, subtree: true, childList: true });
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
      mo.disconnect();
    };
  }, [el, activeSelector]);

  const mask =
    fade.left || fade.right
      ? `linear-gradient(to right, ${fade.left ? "transparent, #000 28px" : "#000 0"}, ${fade.right ? "#000 calc(100% - 28px), transparent" : "#000 100%"})`
      : undefined;
  const style: React.CSSProperties | undefined = mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined;
  return [setEl, style] as const;
}
