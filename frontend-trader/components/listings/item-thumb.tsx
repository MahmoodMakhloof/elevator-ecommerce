"use client";

import * as React from "react";
import { Package } from "lucide-react";

import { firstImageUrl } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export interface ItemThumbProps {
  /** Item `images` JSON (array/string/null) or a single path. */
  images: unknown;
  /** Accessible text; pass "" when the name is already next to the image. */
  alt?: string;
  /** Tailwind size classes, e.g. "size-10". Default "size-12". */
  className?: string;
  /** object-contain for product shots in large previews. */
  fit?: "cover" | "contain";
}

/**
 * Catalog image with an icon placeholder when the item has no photo or the
 * file fails to load. Resolves server-relative /uploads paths to the API host.
 * A photo sits on white in both themes (some have no background of their own).
 */
export function ItemThumb({ images, alt = "", className, fit = "cover" }: ItemThumbProps) {
  const src = firstImageUrl(images);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <span
      className={cn(
        "relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted text-muted-foreground",
        className,
        src && !failed && "bg-photo"
      )}
    >
      {src && !failed ? (
        // Uploaded images are served unoptimized from the API host.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className={cn("size-full", fit === "contain" ? "object-contain" : "object-cover")}
        />
      ) : (
        <Package className="size-1/2 max-h-8 max-w-8" aria-hidden="true" />
      )}
    </span>
  );
}
