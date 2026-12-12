"use client";

/**
 * Image with a reserved frame on surface-sunken that fades in over 200ms
 * once loaded (ق٧): no layout jump, no grey box with text. When the file
 * fails to load, the frame shows the product mark instead of the browser's
 * broken-image icon or an empty grey box.
 */
import { useEffect, useRef, useState } from "react";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { cn } from "@/lib/utils";

export function Img({ src, alt = "", className, frameClassName }: { src: string; alt?: string; className?: string; frameClassName?: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // An image that failed before hydration fired its error event before React
  // was listening, so check once on mount.
  useEffect(() => {
    const el = ref.current;
    if (el?.complete) {
      if (el.naturalWidth === 0) setFailed(true);
      else setLoaded(true);
    }
  }, [src]);
  return (
    <span className={cn("relative block overflow-hidden bg-well", frameClassName)}>
      {failed ? (
        <span role={alt ? "img" : undefined} aria-label={alt || undefined} className="absolute inset-0">
          <ProductImagePlaceholder className="bg-well" iconClassName="size-8" />
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          src={src}
          alt={alt}
          loading="lazy"
          data-loaded={loaded}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn("v2-img absolute inset-0 size-full object-cover", className)}
        />
      )}
    </span>
  );
}
