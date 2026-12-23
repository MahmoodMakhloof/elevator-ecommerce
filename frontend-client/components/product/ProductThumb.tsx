"use client";

/**
 * Small product thumbnail (cart rows, order summary): the photo contained on
 * white (the catalogue's photos are), with a hairline and a shimmer until it loads, and the product mark when
 * there is no photo or the file fails, never the browser's broken-image icon.
 */
import { useState } from "react";
import Image from "next/image";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { trimmedSrc } from "@/lib/media/trimmed";
import { cn } from "@/lib/utils";

export function ProductThumb({
  src,
  sizes,
  className,
  iconClassName,
}: {
  src?: string | null;
  /** Rendered width, e.g. "80px": keeps the optimiser from fetching a hero-size file for a thumbnail. */
  sizes: string;
  className?: string;
  iconClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const show = !!src && !failed;
  return (
    <span className={cn("relative block overflow-hidden", show ? "border bg-photo" : "bg-well", show && !loaded && "skeleton", className)}>
      {show ? (
        <Image
          src={trimmedSrc(src)}
          alt=""
          fill
          sizes={sizes}
          className="v2-img object-contain p-1"
          data-loaded={loaded}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        <ProductImagePlaceholder className="bg-well" iconClassName={iconClassName} />
      )}
    </span>
  );
}
