"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { modelThumbKey, readThumb } from "@/lib/cabin/three/thumb-cache";
import type { CabinCatalog, CabinModel } from "@/lib/cabin/types";
import { cn } from "@/lib/utils";

/**
 * A reference card's picture: the instant illustration (`children`) until a
 * realistic render of the design is ready, which then fades in over it. The
 * render is asked for only while the card is on screen, one card at a time in
 * idle time (lib/cabin/three/thumbnail), and remembered for the session.
 */
export function RealisticThumb({
  model,
  catalog,
  children,
  className,
}: {
  model: CabinModel;
  catalog: CabinCatalog;
  children: ReactNode;
  className?: string;
}) {
  const key = useMemo(() => modelThumbKey(model, catalog), [model, catalog]);
  const [url, setUrl] = useState<string | null>(() => readThumb(key));
  const [shown, setShown] = useState(!!url);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cached = readThumb(key);
    setUrl(cached);
    setShown(!!cached);
    if (cached) return;
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    let cancel: (() => void) | null = null;
    let live = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !cancel) {
          cancel = () => {};
          void import("@/lib/cabin/three/thumbnail").then(({ requestThumbnail }) => {
            if (!live) return;
            cancel = requestThumbnail(model, catalog, (next) => live && setUrl(next));
          });
        } else if (!entry.isIntersecting && cancel) {
          cancel();
          cancel = null;
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(el);
    return () => {
      live = false;
      observer.disconnect();
      cancel?.();
    };
    // The key captures everything about the model and catalog that shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div ref={box} className={cn("relative size-full", className)}>
      {children}
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          data-realistic-thumb
          onLoad={() => setShown(true)}
          className={cn(
            "absolute inset-0 size-full object-cover transition-opacity duration-500",
            shown ? "opacity-100" : "opacity-0",
          )}
        />
      )}
    </div>
  );
}
