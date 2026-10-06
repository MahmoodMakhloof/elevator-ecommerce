"use client";

import Image from "next/image";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { cn } from "@/lib/utils";

/**
 * Main product image + thumbnail strip. State lives in ItemDetailClient; this
 * only renders it. A broken main image swaps to the token placeholder.
 */
export function ProductGallery({
  images,
  activeImage,
  onSelect,
  itemName,
  showActiveImage,
  activeSrc,
  onActiveError,
  favorited,
  onFavorite,
  isAr,
}: {
  images: string[];
  activeImage: number;
  onSelect: (index: number) => void;
  itemName: string;
  showActiveImage: boolean;
  activeSrc: string | null;
  onActiveError: (src: string) => void;
  favorited: boolean;
  onFavorite: () => void;
  isAr: boolean;
}) {
  return (
    <div className="space-y-3 lg:sticky lg:top-24 lg:self-start">
      <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-border bg-card">
        {showActiveImage && activeSrc ? (
          <Image
            src={activeSrc}
            alt={itemName}
            fill
            sizes="(max-width: 1024px) 100vw, 55vw"
            className="object-contain p-6"
            priority
            onError={() => onActiveError(activeSrc)}
          />
        ) : (
          <ProductImagePlaceholder iconClassName="h-16 w-16" />
        )}
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="absolute end-3 top-3 h-11 w-11 rounded-full bg-card/90 backdrop-blur-md"
          onClick={onFavorite}
          aria-label={isAr ? "إضافة للمفضلة" : "Toggle favorite"}
          aria-pressed={favorited}
        >
          <Heart
            className={cn(
              "!size-5 transition-colors",
              favorited ? "fill-destructive text-destructive" : "text-muted-foreground"
            )}
          />
        </Button>
      </div>

      {images.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {images.map((img, index) => (
            <Button
              key={img + index}
              type="button"
              variant="ghost"
              className={cn(
                "relative aspect-square h-auto min-h-11 w-full overflow-hidden rounded-md border bg-card p-0 hover:bg-card",
                index === activeImage
                  ? "border-primary ring-2 ring-primary/30"
                  : "border-border hover:border-border-strong"
              )}
              onClick={() => onSelect(index)}
              aria-label={`${itemName} ${index + 1}`}
              aria-current={index === activeImage ? "true" : undefined}
            >
              <Image
                src={img}
                alt={`${itemName} ${index + 1}`}
                fill
                sizes="(max-width: 768px) 20vw, 100px"
                className="object-contain p-1.5"
              />
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
