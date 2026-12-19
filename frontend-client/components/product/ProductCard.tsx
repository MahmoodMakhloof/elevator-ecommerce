"use client";

import { useStoreCurrency } from "@/lib/store/store-currency";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Heart, ShoppingCart, FileText } from "lucide-react";
import { Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useI18n } from "@/lib/i18n";
import { productPath } from "@/lib/seo/site";
import { trimmedSrc } from "@/lib/media/trimmed";
import { cn, isUnpriced } from "@/lib/utils";
import { Price } from "@/components/v2/Price";
import { useShopCopy } from "@/lib/i18n/shop";
import { storeItemRequestHref } from "@/lib/market/item-request";
import { useV11 } from "@/lib/i18n/v11";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { ProPriceBadge } from "@/components/product/ProPriceBadge";
import { useProPricedItem } from "@/lib/catalog/use-pro-prices";
import { proOf } from "@/lib/catalog/pro-price";
import { toast } from "sonner";
import Link from "next/link";

interface ProductCardProps {
  item: Item;
  /** Mark above-the-fold images as high priority for LCP */
  priority?: boolean;
  /** Rendered image width per breakpoint; match the grid the card sits in. */
  sizes?: string;
}

export function ProductCard({
  item: listedItem,
  priority = false,
  sizes = "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw",
}: ProductCardProps) {
  // The signed-in account's price: a verified pro's price is fetched on the
  // client (the grid HTML is shared and anonymous), batched across cards.
  const item = useProPricedItem(listedItem);
  const pro = proOf(item);
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();
  const { t, locale } = useI18n();
  const copy = useShopCopy();
  const v11 = useV11();
  const router = useRouter();
  const currency = useStoreCurrency();

  // Avoid hydration mismatch by deferring favorites state until after mount
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  // Swap to the token placeholder when there is no image or the URL fails
  const [imageError, setImageError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const handleAddToCart = () => {
    // Quote-only items go to the cart's quote section (v11 decision 2).
    if (isUnpriced(item)) {
      addItem(item, 1, undefined, 0, "QUOTE");
      toast.success(v11.product.addedToQuote, { action: { label: locale === "ar" ? "عرض السلة" : "View cart", onClick: () => router.push("/cart") } });
      return;
    }
    const price = item.finalPrice || 0;
    addItem(item, 1, undefined, price);
    toast.success(t.items.addedToCart, { action: { label: locale === "ar" ? "عرض السلة" : "View cart", onClick: () => router.push("/cart") } });
  };

  const handleFavorite = async () => {
    try {
      const added = await toggleFavorite(item.id);
      toast.success(added ? copy.product.favoriteAdded : copy.product.favoriteRemoved);
    } catch {
      toast.error(copy.product.favoriteFailed);
    }
  };

  const image =
    Array.isArray(item.images) && item.images.length > 0
      ? item.images[0]
      : null;
  const showImage = image != null && !imageError;
  const price = item.finalPrice || 0;
  const unpriced = isUnpriced(item);
  const stockAvailable = item.stockAvailability?.isAvailable || false;
  const favorited = mounted && isFavorite(item.id);

  // Get localized item name and description
  const itemName = locale === 'ar' ? (item.nameAr || item.name) : item.name;
  const categoryName = locale === 'ar' ? (item.category?.nameAr || item.category?.name) : item.category?.name;
  // Only a linked manufacturer: unlinked brand text may be a source shop.
  const brandName = item.brandRef
    ? locale === "ar" ? item.brandRef.nameAr || item.brandRef.name : item.brandRef.name
    : null;
  const eyebrow = brandName || categoryName;

  return (
    // Premium surface (ق٢): shadow-1, radius 16, no border; no hover lift.
    <div className="group relative flex h-full flex-col overflow-hidden rounded-lg bg-card shadow-1">
      {/* Image — 1:1 on the sunken well (ق٧), reserved before it loads */}
      <Link href={productPath(item)} className="focus-ring relative block rounded-t-lg" tabIndex={-1} aria-hidden>
        <div className={cn("relative aspect-square w-full overflow-hidden bg-well", showImage && !loaded && "skeleton")}>
          {showImage ? (
            <Image
              src={trimmedSrc(image)}
              alt=""
              fill
              priority={priority}
              sizes={sizes}
              className="v2-img object-contain p-[10%]"
              data-loaded={loaded}
              onLoad={() => setLoaded(true)}
              onError={() => setImageError(true)}
            />
          ) : (
            <ProductImagePlaceholder className="bg-well" />
          )}
        </div>
      </Link>

      {/* Favorite — 44px target over the image corner */}
      <button
        type="button"
        onClick={handleFavorite}
        className="focus-ring absolute end-1 top-1 z-20 grid h-11 w-11 place-items-center rounded-full"
        aria-label={favorited ? copy.product.favoriteRemove : copy.product.favoriteAdd}
        aria-pressed={favorited}
      >
        <span className="grid h-9 w-9 place-items-center rounded-full bg-card shadow-1">
          <Heart
            className={cn(
              "h-[18px] w-[18px] transition-colors duration-200",
              favorited ? "fill-destructive text-destructive" : "text-muted-foreground"
            )}
            strokeWidth={1.75}
          />
        </span>
      </button>

      {/* Content */}
      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        {eyebrow && <p className="truncate text-[13px] text-muted-foreground">{eyebrow}</p>}

        <div className="flex-1">
          <Link href={productPath(item)} className="focus-ring rounded-sm">
            <h3 className="line-clamp-2 text-[15px] font-medium leading-snug text-foreground">
              {itemName}
            </h3>
          </Link>
        </div>

        {/* Price + Add. A quote-only product (no supplier price) has one action
            instead: the open-market request prefilled with it (owner 2026-12-07). */}
        {unpriced ? (
          <div className="mt-2 flex items-center gap-2">
            {/* Phone grid cards are ~170px wide: the label may wrap to two short lines inside the
                button (never past its edge, never truncated); the icon shows from sm up. */}
            <Button variant="outline" asChild className="h-auto min-h-11 min-w-0 flex-1 gap-2 whitespace-normal px-2 py-1 text-center text-[13px] leading-tight text-action-text sm:px-3 sm:text-sm">
              <Link href={storeItemRequestHref(item)} aria-label={v11.product.askQuoteFor(itemName)}>
                <FileText className="hidden h-4 w-4 shrink-0 sm:block" strokeWidth={1.75} />
                <span>{v11.product.askQuote}</span>
              </Link>
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={handleAddToCart}
              className="shrink-0"
              aria-label={v11.product.addToCartFor(itemName)}
            >
              <ShoppingCart className="h-5 w-5" strokeWidth={1.75} />
            </Button>
          </div>
        ) : (
          <div className="mt-2 flex items-end justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-1">
              <Price amount={price} currency={currency} size="md" className="text-foreground" />
              {pro ? (
                <ProPriceBadge type={pro.type} regularPrice={pro.regularPrice} size="sm" />
              ) : (
                <span className={cn("text-[13px]", stockAvailable ? "text-success" : "text-muted-foreground")}>
                  {stockAvailable ? copy.product.inStock : copy.product.outOfStock}
                </span>
              )}
            </div>
            <Button
              variant="electric"
              size="icon"
              onClick={handleAddToCart}
              disabled={!stockAvailable}
              className="shrink-0"
              aria-label={copy.card.add(itemName)}
            >
              <ShoppingCart className="h-5 w-5" strokeWidth={1.75} />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
