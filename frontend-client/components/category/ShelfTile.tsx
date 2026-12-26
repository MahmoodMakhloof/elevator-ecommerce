"use client";

import Link from "next/link";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { Img } from "@/components/v2/Img";
import { arProducts } from "@/lib/i18n/plural";
import { shelfPicture } from "@/lib/media/shelf-picture";
import { categoryPath } from "@/lib/seo/site";
import type { Category } from "@/lib/types";
import { cn } from "@/lib/utils";

/** One part of the lift on the catalogue's pages: its picture on white, its name, and how many products it has. */
export function ShelfTile({ shelf, ar, className }: { shelf: Category; ar: boolean; className?: string }) {
  const name = ar ? shelf.nameAr || shelf.name : shelf.name;
  const count = shelf._count?.items ?? 0;
  const picture = shelfPicture(shelf.image);
  return (
    <Link href={categoryPath(shelf)} className={cn("focus-ring group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card transition-shadow hover:shadow-2", className)}>
      {picture ? (
        <Img src={picture} alt={ar ? `${name} للمصاعد` : `Elevator ${name}`} frameClassName="aspect-square w-full bg-photo" className="object-contain p-1 transition-transform duration-300 group-hover:scale-[1.03]" />
      ) : (
        <span className="block aspect-square w-full bg-photo">
          <ProductImagePlaceholder iconClassName="size-6" />
        </span>
      )}
      <span className="flex flex-1 flex-col gap-1 px-2 py-2 text-center">
        <span className="line-clamp-2 text-[13px] font-semibold leading-snug sm:text-sm">{name}</span>
        {count > 0 ? <span className="text-xs text-muted-foreground tabular-nums">{ar ? arProducts(count) : `${count} products`}</span> : null}
      </span>
    </Link>
  );
}
