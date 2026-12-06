"use client";

/**
 * Image with a reserved frame on surface-sunken that fades in over 200ms
 * once loaded (ق٧): no layout jump, no grey box with text.
 */
import { useState } from "react";
import { cn } from "@/lib/utils";

export function Img({ src, alt = "", className, frameClassName }: { src: string; alt?: string; className?: string; frameClassName?: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className={cn("relative block overflow-hidden bg-well", frameClassName)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        data-loaded={loaded}
        onLoad={() => setLoaded(true)}
        className={cn("v2-img absolute inset-0 size-full object-cover", className)}
      />
    </span>
  );
}
