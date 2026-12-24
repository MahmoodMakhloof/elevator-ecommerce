"use client";

/**
 * A catalog-linked request line (v11 decision 4): the catalog name and photo
 * shown LOCKED, with the «من كتالوج مونترا» chip. Nothing here is editable;
 * the note, extra photos, quantity and condition live next to it.
 */
import type { ReactNode } from "react";
import { Lock, Package } from "lucide-react";
import { Img } from "@/components/v2/Img";
import { trimmedSrc } from "@/lib/media/trimmed";
import { useV11 } from "@/lib/i18n/v11";
import { cn } from "@/lib/utils";

export function CatalogChip({ className }: { className?: string }) {
  const v11 = useV11();
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full bg-action-soft px-2 text-[12px] font-semibold text-action-text",
        className,
      )}
    >
      <Lock aria-hidden className="size-3" strokeWidth={2} />
      {v11.batch.catalog}
    </span>
  );
}

export function CatalogCard({
  name,
  image,
  meta,
  action,
  className,
}: {
  name: string;
  image?: string | null;
  /** A short line under the name (category, brand). */
  meta?: string | null;
  /** Trailing control (remove). */
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start gap-3", className)}>
      {image ? (
        <Img src={image.startsWith("/") ? trimmedSrc(image) : image} frameClassName="size-16 shrink-0 rounded-sm bg-photo" className="object-contain p-1" />
      ) : (
        <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-sm bg-well text-muted-foreground">
          <Package className="size-6" strokeWidth={1.5} />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <CatalogChip />
        <p className="m-0 line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">{name}</p>
        {meta ? <p className="m-0 truncate text-[13px] text-muted-foreground">{meta}</p> : null}
      </div>
      {action}
    </div>
  );
}
