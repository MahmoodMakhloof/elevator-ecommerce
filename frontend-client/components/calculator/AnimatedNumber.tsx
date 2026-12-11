"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A number that counts up/down to its new value (the price calculator's
 * motion language: the totals tick instead of jumping). Every value comes from
 * the caller's real estimate; the first render shows the final value at once
 * (so the server-rendered price is in the HTML) and `prefers-reduced-motion`
 * skips the tween.
 */
export function AnimatedNumber({
  value,
  format,
  duration = 650,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
}) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = from.current;
    if (reduce || start === value) {
      from.current = value;
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = start + (value - start) * eased;
      from.current = cur;
      setShown(p === 1 ? value : Math.round(cur));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <span>{format(shown)}</span>;
}
