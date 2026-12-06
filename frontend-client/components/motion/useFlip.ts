"use client";

/**
 * FLIP for live lists (v7 motion on real data): when polling re-orders a list
 * (a cheaper offer lands, a new request arrives), each row glides from its
 * old place to the new one (600 ms) and a row that was not there before drops
 * in. Rows carry `data-flip`; React keeps a keyed row's element, so rows are
 * tracked by element. Hidden copies (offsetParent null, e.g. the other
 * breakpoint's list) are ignored. Positions are layout offsets, read once per
 * change. prefers-reduced-motion: no animation.
 */
import { useLayoutEffect, useRef, type RefObject } from "react";

const EASE = "cubic-bezier(.2,.8,.2,1)";

export function useFlip(container: RefObject<HTMLElement | null>, signature: string) {
  const prev = useRef<WeakMap<Element, number> | null>(null);
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const rows = [...el.querySelectorAll<HTMLElement>("[data-flip]")].filter((n) => n.offsetParent !== null);
    const before = prev.current;
    const now = new WeakMap<Element, number>();
    for (const n of rows) now.set(n, n.offsetTop);
    prev.current = now;
    if (!before || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // A whole new list (tab or filter switch): no arrivals to show.
    if (rows.length && rows.every((n) => !before.has(n))) return;
    for (const n of rows) {
      const was = before.get(n);
      const top = n.offsetTop;
      if (was == null) {
        n.animate(
          [
            { opacity: 0, transform: "translateY(-24px)" },
            { opacity: 1, transform: "translateY(2px)", offset: 0.7 },
            { opacity: 1, transform: "none" },
          ],
          { duration: 460, easing: EASE },
        );
      } else if (was !== top) {
        n.animate([{ transform: `translateY(${was - top}px)` }, { transform: "none" }], { duration: 600, easing: EASE });
      }
    }
  }, [container, signature]);
}
